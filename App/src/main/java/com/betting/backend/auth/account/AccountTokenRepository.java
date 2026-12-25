package com.betting.backend.auth.account;

import java.time.Instant;
import java.util.Optional;

import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Modifying;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

public interface AccountTokenRepository extends JpaRepository<AccountToken, Long> {

    @Query("""
            select token.userId
            from AccountToken token
            where token.tokenHash = :hash and token.purpose = :purpose
            """)
    Optional<Long> findOwnerId(@Param("hash") String hash,
                               @Param("purpose") AccountTokenPurpose purpose);

    /** Returns 1 only for the caller that actually spends the token. */
    @Modifying
    @Query("""
            delete from AccountToken token
            where token.tokenHash = :hash
              and token.purpose = :purpose
              and token.expiresAt > :now
            """)
    int consume(@Param("hash") String hash,
                @Param("purpose") AccountTokenPurpose purpose,
                @Param("now") Instant now);

    @Modifying
    @Query("""
            delete from AccountToken token
            where token.userId = :userId and token.purpose = :purpose
            """)
    void revoke(@Param("userId") Long userId,
                @Param("purpose") AccountTokenPurpose purpose);
}
