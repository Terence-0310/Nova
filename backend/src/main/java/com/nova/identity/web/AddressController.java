package com.nova.identity.web;

import java.net.URI;
import java.util.List;

import org.springframework.http.ResponseEntity;
import org.springframework.security.core.annotation.AuthenticationPrincipal;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

import jakarta.validation.Valid;

import com.nova.common.security.AuthenticatedUser;
import com.nova.identity.application.AddressBookService;
import com.nova.identity.application.AddressView;

/** The caller's own address book ("me" in the path: there is no way to address another user's book). */
@RestController
@RequestMapping("/api/v1/users/me/addresses")
class AddressController {

    private final AddressBookService addressBook;

    AddressController(AddressBookService addressBook) {
        this.addressBook = addressBook;
    }

    @GetMapping
    List<AddressView> list(@AuthenticationPrincipal AuthenticatedUser caller) {
        return addressBook.list(caller.id());
    }

    @GetMapping("/{addressId}")
    AddressView get(@AuthenticationPrincipal AuthenticatedUser caller, @PathVariable long addressId) {
        return addressBook.get(caller.id(), addressId);
    }

    @PostMapping
    ResponseEntity<AddressView> add(@AuthenticationPrincipal AuthenticatedUser caller,
                                    @Valid @RequestBody AddressRequests.Create request) {
        AddressView created = addressBook.add(caller.id(), request.details(), request.requestedDefault());
        return ResponseEntity.created(URI.create("/api/v1/users/me/addresses/" + created.id())).body(created);
    }

    @PutMapping("/{addressId}")
    AddressView update(@AuthenticationPrincipal AuthenticatedUser caller, @PathVariable long addressId,
                       @Valid @RequestBody AddressRequests.Update request) {
        return addressBook.update(caller.id(), addressId, request.details());
    }

    @PostMapping("/{addressId}/default")
    AddressView makeDefault(@AuthenticationPrincipal AuthenticatedUser caller, @PathVariable long addressId) {
        return addressBook.makeDefault(caller.id(), addressId);
    }

    @DeleteMapping("/{addressId}")
    ResponseEntity<Void> delete(@AuthenticationPrincipal AuthenticatedUser caller, @PathVariable long addressId) {
        addressBook.delete(caller.id(), addressId);
        return ResponseEntity.noContent().build();
    }
}
