package com.nova.identity.domain;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.Id;
import jakarta.persistence.Table;

import org.hibernate.annotations.Immutable;

/** Platform role (reference data seeded by migrations; the application never writes it). */
@Entity
@Immutable
@Table(name = "roles")
public class Role {

    public static final String CUSTOMER = "CUSTOMER";

    @Id
    private Long id;

    @Column(name = "code", nullable = false, length = 32)
    private String code;

    protected Role() {
    }

    public Long getId() {
        return id;
    }

    public String getCode() {
        return code;
    }
}
