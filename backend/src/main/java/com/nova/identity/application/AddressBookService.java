package com.nova.identity.application;

import java.time.Clock;
import java.util.List;
import java.util.Map;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.nova.common.error.BusinessException;
import com.nova.common.error.ErrorCode;
import com.nova.identity.domain.Address;
import com.nova.identity.domain.AddressRepository;
import com.nova.identity.domain.UserRepository;

/**
 * A customer's own address book. The owner always comes from the authenticated caller, never from
 * the request, and every lookup is scoped by it.
 * <p>
 * Invariants kept here (the database enforces the first two as a safety net):
 * <ol>
 *   <li>at most one default among active addresses;</li>
 *   <li>a deleted address is never the default;</li>
 *   <li>a non-empty book always has exactly one default — the first address becomes default, and
 *       deleting the default promotes the most recently created remaining address;</li>
 *   <li>at most {@value #MAX_ACTIVE_ADDRESSES} active addresses per user.</li>
 * </ol>
 * Every write first locks the owner's row, so concurrent requests of the same user are serialized and
 * cannot race past the limit or produce two defaults.
 */
@Service
public class AddressBookService {

    public static final int MAX_ACTIVE_ADDRESSES = 10;
    private static final long NO_ADDRESS = -1L;

    private final AddressRepository addresses;
    private final UserRepository users;
    private final Clock clock;

    AddressBookService(AddressRepository addresses, UserRepository users, Clock clock) {
        this.addresses = addresses;
        this.users = users;
        this.clock = clock;
    }

    @Transactional(readOnly = true)
    public List<AddressView> list(long ownerId) {
        return addresses.findActiveByUser(ownerId).stream().map(AddressView::of).toList();
    }

    @Transactional(readOnly = true)
    public AddressView get(long ownerId, long addressId) {
        return AddressView.of(find(ownerId, addressId));
    }

    @Transactional
    public AddressView add(long ownerId, Address.Details details, boolean requestDefault) {
        users.lockRow(ownerId);
        long active = addresses.countActive(ownerId);
        if (active >= MAX_ACTIVE_ADDRESSES) {
            throw new BusinessException(ErrorCode.ADDRESS_LIMIT_REACHED,
                    "Mỗi tài khoản lưu tối đa " + MAX_ACTIVE_ADDRESSES + " địa chỉ",
                    Map.of("limit", MAX_ACTIVE_ADDRESSES));
        }
        boolean makeDefault = requestDefault || active == 0;
        if (makeDefault) {
            addresses.clearDefault(ownerId, NO_ADDRESS);
        }
        return AddressView.of(addresses.saveAndFlush(Address.create(ownerId, details, makeDefault)));
    }

    @Transactional
    public AddressView update(long ownerId, long addressId, Address.Details details) {
        users.lockRow(ownerId);
        Address address = find(ownerId, addressId);
        address.update(details);
        return AddressView.of(addresses.saveAndFlush(address));
    }

    /** Idempotent: making the current default the default again changes nothing. */
    @Transactional
    public AddressView makeDefault(long ownerId, long addressId) {
        users.lockRow(ownerId);
        Address address = find(ownerId, addressId);
        if (!address.isDefault()) {
            addresses.clearDefault(ownerId, addressId);
            address.markDefault();
            addresses.saveAndFlush(address);
        }
        return AddressView.of(address);
    }

    @Transactional
    public void delete(long ownerId, long addressId) {
        users.lockRow(ownerId);
        Address address = find(ownerId, addressId);
        boolean wasDefault = address.isDefault();
        address.delete(clock.instant());
        // Flush now: the old default must be cleared in the database before a successor is promoted.
        addresses.saveAndFlush(address);
        if (wasDefault) {
            addresses.findNewestActive(ownerId).ifPresent(successor -> {
                successor.markDefault();
                addresses.saveAndFlush(successor);
            });
        }
    }

    private Address find(long ownerId, long addressId) {
        return addresses.findActive(ownerId, addressId)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND, "Không tìm thấy địa chỉ"));
    }
}
