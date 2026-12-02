package com.nova.identity.application;

import java.time.Instant;

import com.nova.identity.domain.Address;

/** Read model of an address-book entry, built inside the transaction. */
public record AddressView(long id, String label, String recipientName, String recipientPhone,
                          String province, String ward, String addressLine, boolean isDefault,
                          Instant createdAt, Instant updatedAt) {

    static AddressView of(Address address) {
        return new AddressView(address.getId(), address.getLabel(), address.getRecipientName(),
                address.getRecipientPhone(), address.getProvince(), address.getWard(), address.getAddressLine(),
                address.isDefault(), address.getCreatedAt(), address.getUpdatedAt());
    }
}
