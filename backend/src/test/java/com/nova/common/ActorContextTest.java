package com.nova.common;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import java.util.Set;
import java.util.UUID;

import org.junit.jupiter.api.AfterEach;
import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.boot.test.context.TestConfiguration;
import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Import;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.security.core.context.SecurityContextHolder;
import org.springframework.transaction.annotation.Transactional;

import com.nova.common.security.AuthenticatedUser;
import com.nova.common.security.NovaAuthenticationToken;
import com.nova.support.IntegrationTest;

/** backend-handoff §5.3: user-initiated transactions carry nova.actor_user_id; nothing leaks across transactions. */
@Import(ActorContextTest.Probe.class)
class ActorContextTest extends IntegrationTest {

    @TestConfiguration
    static class Probe {

        private final JdbcTemplate jdbc;

        Probe(JdbcTemplate jdbc) {
            this.jdbc = jdbc;
        }

        @Bean
        ActorProbe actorProbe() {
            return new ActorProbe(jdbc);
        }
    }

    static class ActorProbe {

        private final JdbcTemplate jdbc;

        ActorProbe(JdbcTemplate jdbc) {
            this.jdbc = jdbc;
        }

        /** What a database trigger would see as the acting user (nova.current_actor_id()). */
        @Transactional
        public Long actorSeenByDatabase() {
            return jdbc.queryForObject("SELECT nova.current_actor_id()", Long.class);
        }

        public Long actorOutsideTransaction() {
            return jdbc.queryForObject("SELECT nova.current_actor_id()", Long.class);
        }
    }

    @Autowired
    private ActorProbe probe;

    @AfterEach
    void clearSecurityContext() {
        SecurityContextHolder.clearContext();
    }

    @Test
    void authenticatedTransactionCarriesTheActor() {
        signInAs(4242L);

        assertThat(probe.actorSeenByDatabase()).isEqualTo(4242L);
    }

    @Test
    void anonymousTransactionHasNoActor() {
        assertThat(probe.actorSeenByDatabase()).isNull();
    }

    @Test
    void actorNeverLeaksToTheNextTransactionOnAPooledConnection() {
        signInAs(4242L);
        assertThat(probe.actorSeenByDatabase()).isEqualTo(4242L);

        SecurityContextHolder.clearContext();

        // repeat enough times to reuse every pooled connection at least once
        for (int i = 0; i < 20; i++) {
            assertThat(probe.actorSeenByDatabase()).isNull();
            assertThat(probe.actorOutsideTransaction()).isNull();
        }
    }

    private static void signInAs(long userId) {
        AuthenticatedUser user = new AuthenticatedUser(userId, UUID.randomUUID(), "actor@example.com", Set.of("CUSTOMER"));
        SecurityContextHolder.getContext().setAuthentication(new NovaAuthenticationToken(user, null, List.of()));
    }
}
