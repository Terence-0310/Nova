#!/usr/bin/env bash
# Vòng sao lưu của dịch vụ `backup` trong docker-compose.yml (image postgres:18, thư mục /backups = ./data/backups).
#
# Mỗi ngày (và mỗi lần khởi động): pg_dump → mã hóa AES-256-CBC (PBKDF2-SHA256 600k vòng) → nova-docker-*.dump.enc
# kèm .hmac (HMAC-SHA256, phát hiện file bị sửa). Giải mã: npm run restore -- <file> hoặc lệnh openssl trong docs/SECURITY.md.
#
# Sau mỗi lần sao lưu thành công, dọn bản cũ (chỉ file nova-docker-*; bản của `npm run backup` tự dọn riêng):
#   - Trong BACKUP_KEEP_DAYS ngày gần nhất (mặc định 30): mỗi ngày giữ 1 bản, là bản mới nhất của ngày đó.
#   - Cũ hơn: xóa.
#   - Luôn giữ BACKUP_KEEP_MIN bản mới nhất (mặc định 7) dù quy tắc trên nói gì — đồng hồ sai hay lâu ngày
#     không sao lưu được cũng không xóa sạch điểm khôi phục.
#   - File .partial (lần sao lưu lỗi) cũ hơn 1 ngày: xóa.
#
#   bash docker-backup.sh               chạy vòng sao lưu (mặc định)
#   bash docker-backup.sh --prune-only  chỉ dọn một lần rồi thoát (để kiểm thử quy tắc)
set -o pipefail
umask 077

DIR="${BACKUP_DIR:-/backups}"
KEEP_DAYS="${BACKUP_KEEP_DAYS:-30}"
KEEP_MIN="${BACKUP_KEEP_MIN:-7}"

prune() {
  local cutoff seen="" i=0 removed=0 ts day f
  cutoff=$(date -d "-${KEEP_DAYS} days" +%Y%m%d) || return 1
  # Bản mới nhất trước: tên chứa YYYYMMDD-HHMMSS (kể cả dạng nova-docker-predeploy-… và …-predeploy)
  while read -r ts f; do
    i=$((i + 1))
    day=${ts:0:8}
    if [ "$i" -le "$KEEP_MIN" ] || { [ "$day" -ge "$cutoff" ] && [[ " $seen " != *" $day "* ]]; }; then
      seen="$seen $day"
      continue
    fi
    rm -f -- "$DIR/$f" "$DIR/$f.hmac" && removed=$((removed + 1))
  done < <(
    find "$DIR" -maxdepth 1 -type f -name 'nova-docker-*.dump.enc' -printf '%f\n' \
      | sed -nE 's/^(.*[^0-9]|)([0-9]{8})-([0-9]{6})([^0-9].*)$/\2\3 &/p' \
      | sort -r
  )
  find "$DIR" -maxdepth 1 -type f -name 'nova-docker-*.partial' -mmin +1440 -delete
  echo "dọn bản cũ: xóa $removed bản (giữ mỗi ngày 1 bản trong $KEEP_DAYS ngày, luôn giữ $KEEP_MIN bản mới nhất)"
}

if [ "${1:-}" = "--prune-only" ]; then
  prune
  exit $?
fi

# Khi Docker khởi động lại (restart: unless-stopped), container này có thể chạy trước khi db nhận kết nối
# (depends_on chỉ áp dụng lúc `compose up`). Nên luôn chờ db sẵn sàng, và nếu lỗi thì thử lại sau 5 phút
# thay vì đợi tới chu kỳ 24 giờ sau.
while true; do
  until pg_isready -h db -U nova -d nova_academy -q; do sleep 5; done
  f="$DIR/nova-docker-$(date +%Y%m%d-%H%M%S).dump.enc"
  if pg_dump -h db -U nova -d nova_academy -Fc \
      | openssl enc -aes-256-cbc -pbkdf2 -iter 600000 -md sha256 -salt -pass env:BACKUP_PASSPHRASE -out "$f.partial" \
    && mac=$(openssl dgst -sha256 -hmac "$BACKUP_PASSPHRASE" -r "$f.partial" | cut -d' ' -f1) \
    && echo "$mac" > "$f.hmac" && mv "$f.partial" "$f"; then
    echo "backup ok (mã hóa): $f"
    prune || echo "dọn bản cũ LỖI (bản sao lưu mới vẫn được giữ)"
    sleep 86400
  else
    echo "backup LỖI, thử lại sau 5 phút"
    sleep 300
  fi
done
