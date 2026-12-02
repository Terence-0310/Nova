# Conceptual Model — Nova v3.0 Marketplace

Mô hình khái niệm (độc lập kỹ thuật). Mô hình logic/quan hệ: `logical-model.md`; sơ đồ chi tiết: `diagrams/README.md`.

## 1. Bức tranh tổng thể

```mermaid
---
title: Nova v3.0 — mô hình khái niệm
---
erDiagram
    USER ||--o{ STORE_MEMBERSHIP : "làm việc cho"
    SELLER ||--|{ STORE : "sở hữu"
    STORE ||--|{ STORE_MEMBERSHIP : "có"
    MASTER_PRODUCT ||--|{ MASTER_VARIANT : "có"
    MASTER_VARIANT ||--o{ COMPATIBILITY_VERDICT : "Nova Fit"
    DEVICE ||--o{ COMPATIBILITY_VERDICT : "được kiểm tra"
    STORE ||--o{ LISTING : "đăng bán"
    MASTER_PRODUCT ||--o{ LISTING : "được bán qua"
    LISTING ||--|{ OFFER_SKU : "có"
    MASTER_VARIANT ||--o{ OFFER_SKU : "được bán qua"
    OFFER_SKU ||--o{ STOCK : "tồn tại kho shop"
    USER ||--o{ ORDER : "đặt"
    ORDER ||--|{ SELLER_ORDER : "tách theo shop"
    STORE ||--o{ SELLER_ORDER : "xử lý"
    SELLER_ORDER ||--|{ ORDER_LINE : "gồm"
    OFFER_SKU ||--o{ ORDER_LINE : "snapshot"
    ORDER ||--o{ PAYMENT : "thanh toán"
    PAYMENT ||--|{ ALLOCATION : "phân bổ"
    SELLER_ORDER ||--o{ ALLOCATION : "nhận"
    SELLER_ORDER ||--o| COMMISSION : "chịu"
    STORE ||--o{ LEDGER_ENTRY : "công nợ"
    LEDGER_ENTRY |o--o| SETTLEMENT : "được đối soát trong"
    SETTLEMENT ||--o{ PAYOUT : "chi trả"
    SELLER_ORDER ||--o{ CARE_CASE : "ticket / đổi trả / bảo hành"
```

## 2. Khái niệm then chốt

| Khái niệm | Định nghĩa | Ai sở hữu |
|---|---|---|
| Seller (nhà bán) | Cá nhân/hộ/doanh nghiệp được Nova duyệt | Nhà bán; Nova duyệt |
| Store (shop) | Mặt tiền bán hàng, có trạng thái duyệt/đình chỉ, thời gian giữ tiền | Nhà bán |
| Master product / variant | Sản phẩm và biến thể **chuẩn** (một "iPhone case X màu Y" duy nhất trên toàn sàn) | Nova |
| Listing / Offer SKU | Việc một shop bán một sản phẩm chuẩn, với SKU, giá, tồn của shop | Shop; Nova kiểm duyệt |
| Compatibility verdict | Kết luận Nova Fit cho (biến thể chuẩn, thiết bị); dùng chung mọi offer | Nova |
| Order (đơn cha) | Một lần checkout, một payment, trạng thái tổng hợp | Khách |
| Seller order (đơn con) | Phần của một shop trong đơn cha; đơn vị xử lý, giao, hủy, đổi trả, đối soát | Shop |
| Allocation | Phần tiền của payment thuộc một đơn con | Nền tảng |
| Commission | Phí Nova thu trên đơn con, snapshot tại checkout | Nền tảng |
| Ledger entry | Một sự kiện tiền giữa Nova và shop (bán, hoa hồng, hoàn, đảo hoa hồng, điều chỉnh) | Nền tảng; shop xem |
| Settlement / Payout | Kỳ đối soát của shop; khoản chi trả (mô phỏng) | Nền tảng |

## 3. Vòng đời

| Đối tượng | Trạng thái |
|---|---|
| Seller | PENDING → APPROVED / REJECTED; APPROVED ↔ SUSPENDED |
| Store | PENDING_REVIEW → ACTIVE / REJECTED; ACTIVE ↔ SUSPENDED; → CLOSED |
| Listing (kiểm duyệt) | DRAFT → PENDING_REVIEW → APPROVED / REJECTED; trạng thái bán ACTIVE / INACTIVE / SUSPENDED / DISCONTINUED |
| Seller order | PENDING_CONFIRMATION → CONFIRMED → PACKING → SHIPPING → DELIVERED → COMPLETED; CANCELLED (theo ma trận `order_status_transitions`) |
| Order (cha) | **Dẫn xuất**: trạng thái của đơn con kém tiến độ nhất trong các đơn chưa hủy; CANCELLED khi mọi đơn con hủy |
| Allocation | PENDING → COLLECTED / VOIDED |
| Commission record | PENDING → RECOGNIZED / CANCELLED |
| Settlement | DRAFT → APPROVED → PAID; DRAFT → CANCELLED |

## 4. Quy tắc khái niệm quan trọng

1. Catalog chuẩn tách khỏi offer: khách so sánh nhiều shop trên **cùng một** biến thể chuẩn; Nova Fit không bị nhân bản theo shop.
2. Mọi thứ phát sinh sau checkout (giao hàng, hủy, thu COD, hoàn tiền, hoa hồng, đổi trả, đối soát) gắn với **đơn con**, không phải đơn cha.
3. Tiền của khách đi qua Nova; tiền của nhà bán chỉ được xác định qua **ledger** (append-only), không qua tính toán lại từ đơn.
4. Dữ liệu v2 là lịch sử của một shop do nền tảng vận hành; không có hoa hồng/công nợ cho dữ liệu đó.
