package com.nova.identity.domain;

import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/**
 * Every query is scoped by the owner: an address id alone is never enough to reach a row,
 * so another user's id simply looks like "not found".
 */
public interface AddressRepository extends JpaRepository<Address, Long> {

    @Query("""
            SELECT a FROM Address a
             WHERE a.userId = :userId AND a.deletedAt IS NULL
             ORDER BY a.isDefault DESC, a.createdAt DESC, a.id DESC
            """)
    List<Address> findActiveByUser(@Param("userId") long userId);

    @Query("SELECT a FROM Address a WHERE a.id = :id AND a.userId = :userId AND a.deletedAt IS NULL")
    Optional<Address> findActive(@Param("userId") long userId, @Param("id") long id);

    @Query("SELECT count(a) FROM Address a WHERE a.userId = :userId AND a.deletedAt IS NULL")
    long countActive(@Param("userId") long userId);

    /** The entry to promote when the default is deleted: the most recently created remaining one. */
    @Query("""
            SELECT a FROM Address a
             WHERE a.userId = :userId AND a.deletedAt IS NULL
             ORDER BY a.createdAt DESC, a.id DESC
             LIMIT 1
            """)
    Optional<Address> findNewestActive(@Param("userId") long userId);

    /**
     * Clears the current default (except {@code keepId}). Runs as one statement before the new default
     * is written, so the partial unique index never sees two defaults at once.
     */
    @Modifying(flushAutomatically = true)
    @Query("""
            UPDATE Address a SET a.isDefault = false
             WHERE a.userId = :userId AND a.isDefault = true AND a.deletedAt IS NULL AND a.id <> :keepId
            """)
    int clearDefault(@Param("userId") long userId, @Param("keepId") long keepId);

    /**
     * Serializes all address-book changes of one user (default switch, size limit) by locking the
     * owner's users row. FOR NO KEY UPDATE does not block the FK checks of other tables.
     */
    @Query(value = "SELECT id FROM nova.users WHERE id = :userId FOR NO KEY UPDATE", nativeQuery = true)
    Long lockOwner(@Param("userId") long userId);
}
