package com.nova.identity.domain;

import java.time.Instant;
import java.util.Optional;
import java.util.UUID;

import org.springframework.data.jpa.repository.EntityGraph;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface UserRepository extends JpaRepository<User, Long> {

    @EntityGraph(attributePaths = "roles")
    Optional<User> findByEmail(String email);

    @EntityGraph(attributePaths = "roles")
    Optional<User> findByPublicId(UUID publicId);

    @EntityGraph(attributePaths = "roles")
    Optional<User> findWithRolesById(Long id);

    boolean existsByEmail(String email);

    /**
     * Serializes changes that belong to one user (address book, verification codes) by locking the
     * user's row. FOR NO KEY UPDATE does not block FK checks of rows referencing the user.
     */
    @Query(value = "SELECT id FROM nova.users WHERE id = :userId FOR NO KEY UPDATE", nativeQuery = true)
    Long lockRow(@Param("userId") long userId);

    /** Mirrors the partial unique index users_phone_uk (phone unique among non-deleted users). */
    boolean existsByPhoneAndDeletedAtIsNull(String phone);

    /**
     * Counts one failed sign-in atomically (safe under concurrent attempts). Reaching
     * {@code maxAttempts} locks the account until {@code lockUntil} and restarts the counter.
     * <p>
     * Intentionally does not bump {@code version}: the counter is security bookkeeping, and
     * bumping it would make a legitimate concurrent login fail with an optimistic-lock error.
     */
    @Modifying
    @Query(value = """
            UPDATE nova.users
               SET failed_login_attempts = CASE WHEN failed_login_attempts + 1 >= :maxAttempts
                                                THEN 0 ELSE failed_login_attempts + 1 END,
                   locked_until          = CASE WHEN failed_login_attempts + 1 >= :maxAttempts
                                                THEN :lockUntil ELSE locked_until END
             WHERE id = :userId
            """, nativeQuery = true)
    int recordFailedLogin(@Param("userId") long userId, @Param("maxAttempts") int maxAttempts,
                          @Param("lockUntil") Instant lockUntil);
}
