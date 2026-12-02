package com.nova.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Duration;

import org.junit.jupiter.api.Test;

import com.nova.support.IntegrationTest;

class LoginTest extends IntegrationTest {

    private static final String LOGIN = "/api/v1/auth/login";

    @Test
    void signsInAndTheAccessTokenOpensTheAccount() throws Exception {
        String email = uniqueEmail();
        register(email);

        Session session = login(email.toUpperCase(), PASSWORD);

        mvc.perform(get("/api/v1/users/me").header("Authorization", "Bearer " + session.accessToken()))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.id").value(session.userId()));
        assertThat(jdbc.queryForObject("SELECT last_login_at IS NOT NULL FROM nova.users WHERE email = ?",
                Boolean.class, email)).isTrue();
    }

    @Test
    void wrongPasswordAndUnknownEmailGiveTheSameAnswer() throws Exception {
        String email = uniqueEmail();
        register(email);

        String wrongPassword = postJson(LOGIN, loginBody(email, "Wrong12345"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                .andReturn().getResponse().getContentAsString();
        String unknownEmail = postJson(LOGIN, loginBody(uniqueEmail(), PASSWORD))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"))
                .andReturn().getResponse().getContentAsString();

        assertThat(withoutTimestamp(wrongPassword)).isEqualTo(withoutTimestamp(unknownEmail));
    }

    @Test
    void locksTheAccountAfterFiveFailuresEvenForTheRightPassword() throws Exception {
        String email = uniqueEmail();
        register(email);

        for (int attempt = 1; attempt <= 5; attempt++) {
            postJson(LOGIN, loginBody(email, "Wrong12345")).andExpect(status().isUnauthorized());
        }

        postJson(LOGIN, loginBody(email, PASSWORD))
                .andExpect(status().isLocked())
                .andExpect(jsonPath("$.code").value("ACCOUNT_TEMPORARILY_LOCKED"))
                .andExpect(jsonPath("$.lockedUntil").isNotEmpty());

        clock.advance(Duration.ofMinutes(15).plusSeconds(1));
        login(email, PASSWORD);
        assertThat(jdbc.queryForObject(
                "SELECT failed_login_attempts = 0 AND locked_until IS NULL FROM nova.users WHERE email = ?",
                Boolean.class, email)).isTrue();
    }

    @Test
    void successfulLoginResetsTheFailureCounter() throws Exception {
        String email = uniqueEmail();
        register(email);
        for (int attempt = 1; attempt <= 4; attempt++) {
            postJson(LOGIN, loginBody(email, "Wrong12345")).andExpect(status().isUnauthorized());
        }

        login(email, PASSWORD);

        // four more failures would have locked the account had the counter not been reset
        for (int attempt = 1; attempt <= 4; attempt++) {
            postJson(LOGIN, loginBody(email, "Wrong12345")).andExpect(status().isUnauthorized());
        }
        login(email, PASSWORD);
    }

    @Test
    void disabledAccountIsRevealedOnlyToTheRightPassword() throws Exception {
        String email = uniqueEmail();
        register(email);
        setStatus(email, "DISABLED");

        postJson(LOGIN, loginBody(email, "Wrong12345"))
                .andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("INVALID_CREDENTIALS"));
        postJson(LOGIN, loginBody(email, PASSWORD))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_DISABLED"));
    }

    @Test
    void lockedAccountCannotSignIn() throws Exception {
        String email = uniqueEmail();
        register(email);
        setStatus(email, "LOCKED");

        postJson(LOGIN, loginBody(email, PASSWORD))
                .andExpect(status().isForbidden())
                .andExpect(jsonPath("$.code").value("ACCOUNT_LOCKED"));
    }

    @Test
    void pendingVerificationAccountCanSignIn() throws Exception {
        String email = uniqueEmail();
        register(email);

        postJson(LOGIN, loginBody(email, PASSWORD))
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.user.status").value("PENDING_VERIFICATION"));
    }

    @Test
    void missingFieldsAreValidationErrors() throws Exception {
        postJson(LOGIN, "{}")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.errors.length()").value(2));
    }

    private static String withoutTimestamp(String json) {
        return json.replaceAll("\"timestamp\":\"[^\"]+\"", "");
    }
}
