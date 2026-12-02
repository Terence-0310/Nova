package com.nova.identity.domain;

import java.time.Instant;
import java.time.LocalDate;
import java.util.HashSet;
import java.util.Set;
import java.util.UUID;

import jakarta.persistence.Column;
import jakarta.persistence.Entity;
import jakarta.persistence.EnumType;
import jakarta.persistence.Enumerated;
import jakarta.persistence.FetchType;
import jakarta.persistence.GeneratedValue;
import jakarta.persistence.GenerationType;
import jakarta.persistence.Id;
import jakarta.persistence.JoinColumn;
import jakarta.persistence.JoinTable;
import jakarta.persistence.ManyToMany;
import jakarta.persistence.Table;
import jakarta.persistence.Version;

import org.hibernate.annotations.DynamicUpdate;
import org.hibernate.annotations.Generated;
import org.hibernate.generator.EventType;

/**
 * nova.users — one table for customers, platform staff and seller members.
 * <p>
 * {@code @DynamicUpdate} is required, not cosmetic: nova_app may UPDATE only a whitelist of
 * columns (V017), so statements must list just the columns that actually changed.
 * Columns filled by the database (public_id, created_at, updated_at) are read back, never written.
 */
@Entity
@DynamicUpdate
@Table(name = "users")
public class User {

    @Id
    @GeneratedValue(strategy = GenerationType.IDENTITY)
    private Long id;

    @Generated
    @Column(name = "public_id", insertable = false, updatable = false, nullable = false)
    private UUID publicId;

    @Column(name = "email", nullable = false, length = 254)
    private String email;

    @Column(name = "phone", length = 15)
    private String phone;

    @Column(name = "password_hash", nullable = false)
    private String passwordHash;

    @Column(name = "full_name", nullable = false, length = 120)
    private String fullName;

    @Column(name = "date_of_birth")
    private LocalDate dateOfBirth;

    @Enumerated(EnumType.STRING)
    @Column(name = "status", nullable = false, length = 24)
    private UserStatus status;

    @Column(name = "email_verified_at")
    private Instant emailVerifiedAt;

    @Column(name = "failed_login_attempts", nullable = false)
    private short failedLoginAttempts;

    @Column(name = "locked_until")
    private Instant lockedUntil;

    @Column(name = "last_login_at")
    private Instant lastLoginAt;

    @Column(name = "marketing_opt_in", nullable = false)
    private boolean marketingOptIn;

    @Generated
    @Column(name = "created_at", insertable = false, updatable = false, nullable = false)
    private Instant createdAt;

    @Generated(event = {EventType.INSERT, EventType.UPDATE})   // maintained by trigger users_set_updated_at
    @Column(name = "updated_at", insertable = false, updatable = false, nullable = false)
    private Instant updatedAt;

    @Column(name = "deleted_at")
    private Instant deletedAt;

    @Version
    @Column(name = "version", nullable = false)
    private long version;

    @ManyToMany(fetch = FetchType.LAZY)
    @JoinTable(name = "user_roles",
            joinColumns = @JoinColumn(name = "user_id"),
            inverseJoinColumns = @JoinColumn(name = "role_id"))
    private Set<Role> roles = new HashSet<>();

    protected User() {
    }

    /** A new self-registered customer. Status stays PENDING_VERIFICATION until the email is verified. */
    public static User registerCustomer(String normalizedEmail, String passwordHash, String fullName,
                                        String phone, Role customerRole) {
        User user = new User();
        user.email = normalizedEmail;
        user.passwordHash = passwordHash;
        user.fullName = fullName;
        user.phone = phone;
        user.status = UserStatus.PENDING_VERIFICATION;
        user.roles.add(customerRole);
        return user;
    }

    public boolean isTemporarilyLocked(Instant now) {
        return lockedUntil != null && lockedUntil.isAfter(now);
    }

    /** Successful sign-in: clears the brute-force counter and any expired temporary lock. */
    public void recordSuccessfulLogin(Instant now) {
        if (failedLoginAttempts != 0) {
            failedLoginAttempts = 0;
        }
        if (lockedUntil != null) {
            lockedUntil = null;
        }
        lastLoginAt = now;
    }

    public boolean isEmailVerified() {
        return emailVerifiedAt != null;
    }

    /**
     * The owner proved control of the address. A PENDING_VERIFICATION account becomes ACTIVE;
     * other statuses (e.g. LOCKED by an administrator) are not touched.
     */
    public void verifyEmail(Instant now) {
        emailVerifiedAt = now;
        if (status == UserStatus.PENDING_VERIFICATION) {
            status = UserStatus.ACTIVE;
        }
    }

    public Set<String> roleCodes() {
        Set<String> codes = new HashSet<>();
        roles.forEach(role -> codes.add(role.getCode()));
        return codes;
    }

    public Long getId() {
        return id;
    }

    public UUID getPublicId() {
        return publicId;
    }

    public String getEmail() {
        return email;
    }

    public String getPhone() {
        return phone;
    }

    public String getPasswordHash() {
        return passwordHash;
    }

    public String getFullName() {
        return fullName;
    }

    public LocalDate getDateOfBirth() {
        return dateOfBirth;
    }

    public UserStatus getStatus() {
        return status;
    }

    public Instant getEmailVerifiedAt() {
        return emailVerifiedAt;
    }

    public short getFailedLoginAttempts() {
        return failedLoginAttempts;
    }

    public Instant getLockedUntil() {
        return lockedUntil;
    }

    public Instant getLastLoginAt() {
        return lastLoginAt;
    }

    public Instant getCreatedAt() {
        return createdAt;
    }
}
