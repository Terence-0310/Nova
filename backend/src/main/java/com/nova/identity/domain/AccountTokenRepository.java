package com.nova.identity.domain;

import java.time.Instant;
import java.util.List;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AccountTokenRepository extends JpaRepository<AccountToken, Long> {

    /** Only the most recent token of a purpose counts: issuing a new code silently retires older ones. */
    @Query("""
            SELECT t FROM AccountToken t
             WHERE t.userId = :userId AND t.purpose = :purpose
             ORDER BY t.createdAt DESC, t.id DESC
             LIMIT 1
            """)
    Optional<AccountToken> findLatest(@Param("userId") long userId, @Param("purpose") AccountToken.Purpose purpose);

    /** Issue times since {@code since}, oldest first (rate limiting). */
    @Query("""
            SELECT t.createdAt FROM AccountToken t
             WHERE t.userId = :userId AND t.purpose = :purpose AND t.createdAt > :since
             ORDER BY t.createdAt
            """)
    List<Instant> findIssueTimesSince(@Param("userId") long userId, @Param("purpose") AccountToken.Purpose purpose,
                                      @Param("since") Instant since);

    boolean existsByTokenHash(byte[] tokenHash);
}
