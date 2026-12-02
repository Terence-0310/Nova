package com.nova.identity.domain;

import java.time.Instant;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;

/**
 * nova.addresses — a customer's address book entry.
 * <p>
 * Never hard-deleted (nova_app has no DELETE): removal sets {@code deleted_at}. Orders keep their own
 * snapshot (order_address_snapshots), so editing or deleting an entry never changes past orders.
 * Database rules this entity must respect:
 * <ul>
 *   <li>addresses_one_default_per_user_uk — at most one active default per user;</li>
 *   <li>addresses_default_not_deleted_ck — a deleted entry cannot stay default;</li>
 *   <li>V017 grants — only label…address_line, is_default, updated_at, deleted_at are updatable.</li>
 * </ul>
 */
@Entity
@DynamicUpdate
@Table(name = "addresses")
public class Address {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Column(name = "user_id", nullable = false, updatable = false)
    private Long userId;

    @Column(name = "label", length = 40)
    private String label;

    @Column(name = "recipient_name", nullable = false, length = 120)
    private String recipientName;

    @Column(name = "recipient_phone", nullable = false, length = 15)
    private String recipientPhone;

    @Column(name = "province", nullable = false, length = 80)
    private String province;

    @Column(name = "ward", nullable = false, length = 80)
    private String ward;

    @Column(name = "address_line", nullable = false, length = 255)
    private String addressLine;

    @Column(name = "is_default", nullable = false)
    private boolean isDefault;

    @Generated
    @Column(name = "created_at", insertable = false, updatable = false, nullable = false)
    private Instant createdAt;

    @Generated(event = {EventType.INSERT, EventType.UPDATE})   // maintained by trigger addresses_set_updated_at
    @Column(name = "updated_at", insertable = false, updatable = false, nullable = false)
    private Instant updatedAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    protected Address() {
    }

    /** Editable content of an address; values are expected to be trimmed already. */
    public record Details(String label, String recipientName, String recipientPhone,
                         String province, String ward, String addressLine) {
    }

    public static Address create(long userId, Details details, boolean isDefault) {
        Address address = new Address();
        address.userId = userId;
        address.apply(details);
        address.isDefault = isDefault;
        return address;
    }

    public void update(Details details) {
        apply(details);
    }

    public void markDefault() {
        isDefault = true;
    }

    /** Soft delete. Also drops the default flag (addresses_default_not_deleted_ck). */
    public void delete(Instant now) {
        isDefault = false;
        deletedAt = now;
    }

    private void apply(Details details) {
        label = details.label();
        recipientName = details.recipientName();
        recipientPhone = details.recipientPhone();
        province = details.province();
        ward = details.ward();
        addressLine = details.addressLine();
    }

    public Long getId() {
        return id;
    }

    public Long getUserId() {
        return userId;
    }

    public String getLabel() {
        return label;
    }

    public String getRecipientName() {
        return recipientName;
    }

    public String getRecipientPhone() {
        return recipientPhone;
    }

    public String getProvince() {
        return province;
    }

    public String getWard() {
        return ward;
    }

    public String getAddressLine() {
        return addressLine;
    }

    public boolean isDefault() {
        return isDefault;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }

    public Instant getUpdatedAt() {
        return updatedAt;
    }
}
