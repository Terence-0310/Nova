package com.nova.identity.web;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

import com.nova.identity.domain.Address;

/**
 * Request bodies of /api/v1/users/me/addresses. Limits mirror nova.addresses; surrounding spaces are
 * tolerated and stripped before storing. The address belongs to the caller — there is no userId field.
 */
final class AddressRequests {

    /** addresses_phone_format_ck, with surrounding spaces tolerated. */
    static final String PHONE_PATTERN = "^\\s*\\+?[0-9]{9,14}\\s*$";

    private AddressRequests() {
    }

    record Create(
            @Size(max = 40, message = "Nhãn tối đa 40 ký tự")
            String label,

            @NotBlank(message = "Tên người nhận là bắt buộc")
            @Size(max = 120, message = "Tên người nhận tối đa 120 ký tự")
            String recipientName,

            @NotBlank(message = "Số điện thoại người nhận là bắt buộc")
            @Pattern(regexp = PHONE_PATTERN, message = "Số điện thoại gồm 9–14 chữ số, có thể bắt đầu bằng +")
            String recipientPhone,

            @NotBlank(message = "Tỉnh/thành phố là bắt buộc")
            @Size(max = 80, message = "Tỉnh/thành phố tối đa 80 ký tự")
            String province,

            @NotBlank(message = "Phường/xã là bắt buộc")
            @Size(max = 80, message = "Phường/xã tối đa 80 ký tự")
            String ward,

            @NotBlank(message = "Địa chỉ chi tiết là bắt buộc")
            @Size(max = 255, message = "Địa chỉ chi tiết tối đa 255 ký tự")
            String addressLine,

            /** Optional; the first address of a book becomes default regardless. */
            Boolean isDefault) {

        Address.Details details() {
            return AddressRequests.details(label, recipientName, recipientPhone, province, ward, addressLine);
        }

        boolean requestedDefault() {
            return Boolean.TRUE.equals(isDefault);
        }
    }

    /** Full replacement of the editable content. The default flag changes only via POST …/{id}/default. */
    record Update(
            @Size(max = 40, message = "Nhãn tối đa 40 ký tự")
            String label,

            @NotBlank(message = "Tên người nhận là bắt buộc")
            @Size(max = 120, message = "Tên người nhận tối đa 120 ký tự")
            String recipientName,

            @NotBlank(message = "Số điện thoại người nhận là bắt buộc")
            @Pattern(regexp = PHONE_PATTERN, message = "Số điện thoại gồm 9–14 chữ số, có thể bắt đầu bằng +")
            String recipientPhone,

            @NotBlank(message = "Tỉnh/thành phố là bắt buộc")
            @Size(max = 80, message = "Tỉnh/thành phố tối đa 80 ký tự")
            String province,

            @NotBlank(message = "Phường/xã là bắt buộc")
            @Size(max = 80, message = "Phường/xã tối đa 80 ký tự")
            String ward,

            @NotBlank(message = "Địa chỉ chi tiết là bắt buộc")
            @Size(max = 255, message = "Địa chỉ chi tiết tối đa 255 ký tự")
            String addressLine) {

        Address.Details details() {
            return AddressRequests.details(label, recipientName, recipientPhone, province, ward, addressLine);
        }
    }

    private static Address.Details details(String label, String recipientName, String recipientPhone,
                                           String province, String ward, String addressLine) {
        return new Address.Details(label == null || label.isBlank() ? null : label.strip(),
                recipientName.strip(), recipientPhone.strip(), province.strip(), ward.strip(), addressLine.strip());
    }
}
