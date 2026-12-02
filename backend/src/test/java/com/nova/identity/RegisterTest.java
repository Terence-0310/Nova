package com.nova.identity;

import static org.assertj.core.api.Assertions.assertThat;
import static org.hamcrest.Matchers.contains;
import static org.hamcrest.Matchers.containsInAnyOrder;
import static org.hamcrest.Matchers.matchesPattern;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.util.Map;

import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.ValueSource;

import com.nova.support.IntegrationTest;

class RegisterTest extends IntegrationTest {

    private static final String REGISTER = "/api/v1/auth/register";

    @Test
    void registersCustomerPendingVerificationAndReturnsTokens() throws Exception {
        String email = uniqueEmail();

        postJson(REGISTER, """
                {"email":"  %s ","password":"%s","fullName":"  Trần Thị Mai  ","phone":"0987%06d","deviceLabel":"Pixel 9"}"""
                .formatted(email.toUpperCase(), PASSWORD, (int) (Math.random() * 1_000_000)))
                .andExpect(status().isCreated())
                .andExpect(header().string("Cache-Control", "no-store"))
                .andExpect(jsonPath("$.tokenType").value("Bearer"))
                .andExpect(jsonPath("$.accessToken").isNotEmpty())
                .andExpect(jsonPath("$.refreshToken").value(matchesPattern("^[A-Za-z0-9_-]{43}$")))
                .andExpect(jsonPath("$.user.id").value(matchesPattern("^[0-9a-f-]{36}$")))
                .andExpect(jsonPath("$.user.email").value(email))                 // trimmed + lower-cased
                .andExpect(jsonPath("$.user.fullName").value("Trần Thị Mai"))
                .andExpect(jsonPath("$.user.status").value("PENDING_VERIFICATION"))
                .andExpect(jsonPath("$.user.emailVerified").value(false))
                .andExpect(jsonPath("$.user.roles", contains("CUSTOMER")));

        Map<String, Object> row = jdbc.queryForMap(
                "SELECT password_hash, status FROM nova.users WHERE email = ?", email);
        assertThat((String) row.get("password_hash")).startsWith("$2a$10$").doesNotContain(PASSWORD);
        Integer sessions = jdbc.queryForObject("""
                SELECT count(*) FROM nova.refresh_tokens t JOIN nova.users u ON u.id = t.user_id
                WHERE u.email = ? AND t.device_label = 'Pixel 9' AND t.revoked_at IS NULL
                """, Integer.class, email);
        assertThat(sessions).isEqualTo(1);
    }

    @Test
    void rejectsEmailAlreadyUsedIgnoringCase() throws Exception {
        String email = uniqueEmail();
        register(email);

        postJson(REGISTER, registerBody(email.toUpperCase(), PASSWORD, "Someone Else"))
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("EMAIL_ALREADY_USED"))
                .andExpect(jsonPath("$.instance").value(REGISTER));
    }

    @Test
    void rejectsPhoneAlreadyUsed() throws Exception {
        String phone = "+8490%07d".formatted((int) (Math.random() * 10_000_000));
        String first = """
                {"email":"%s","password":"%s","fullName":"A","phone":"%s"}""".formatted(uniqueEmail(), PASSWORD, phone);
        String second = """
                {"email":"%s","password":"%s","fullName":"B","phone":"%s"}""".formatted(uniqueEmail(), PASSWORD, phone);
        postJson(REGISTER, first).andExpect(status().isCreated());

        postJson(REGISTER, second)
                .andExpect(status().isConflict())
                .andExpect(jsonPath("$.code").value("PHONE_ALREADY_USED"));
    }

    @Test
    void reportsEveryInvalidFieldAtOnce() throws Exception {
        postJson(REGISTER, """
                {"email":"not-an-email","password":"short","fullName":"  ","phone":"12ab"}""")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("VALIDATION_FAILED"))
                .andExpect(jsonPath("$.errors[*].field", containsInAnyOrder("email", "fullName", "password", "phone")));
    }

    @ParameterizedTest(name = "weak password \"{0}\" is rejected")
    @ValueSource(strings = {
            "abcdefgh",                     // no digit
            "12345678",                     // no letter
            "abc1234",                      // 7 characters
            " abc12345",                    // leading space
            "ệệệệệệệệệệệệệệệệệệệệệệệệ1"     // 25 characters but 73 UTF-8 bytes (> BCrypt's 72)
    })
    void enforcesPasswordPolicy(String password) throws Exception {
        postJson(REGISTER, registerBody(uniqueEmail(), password, "Weak Password"))
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.errors[0].field").value("password"));
    }

    @Test
    void rejectsMalformedJson() throws Exception {
        postJson(REGISTER, "{\"email\": ")
                .andExpect(status().isBadRequest())
                .andExpect(jsonPath("$.code").value("MALFORMED_REQUEST"));
    }
}
