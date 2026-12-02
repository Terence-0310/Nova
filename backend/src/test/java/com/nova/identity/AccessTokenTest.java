package com.nova.identity;

import static org.springframework.test.web.servlet.request.MockMvcRequestBuilders.get;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.header;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.jsonPath;
import static org.springframework.test.web.servlet.result.MockMvcResultMatchers.status;

import java.time.Instant;
import java.time.temporal.ChronoUnit;
import java.util.UUID;

import javax.crypto.spec.SecretKeySpec;

import org.junit.jupiter.api.Test;
import org.springframework.beans.factory.annotation.Autowired;
import org.springframework.security.oauth2.jose.jws.MacAlgorithm;
import org.springframework.security.oauth2.jwt.JwsHeader;
import org.springframework.security.oauth2.jwt.JwtClaimsSet;
import org.springframework.security.oauth2.jwt.JwtEncoder;
import org.springframework.security.oauth2.jwt.JwtEncoderParameters;
import org.springframework.security.oauth2.jwt.NimbusJwtEncoder;
import org.springframework.test.web.servlet.ResultActions;

import com.nova.support.IntegrationTest;

/** Every way an access token can be wrong must end in the same 401, never in a 500 or a 200. */
class AccessTokenTest extends IntegrationTest {

    private static final String ME = "/api/v1/users/me";

    @Autowired
    private JwtEncoder novaEncoder;

    @Test
    void meReturnsTheCallersProfile() throws Exception {
        String email = uniqueEmail();
        Session session = register(email);

        callMe(session.accessToken())
                .andExpect(status().isOk())
                .andExpect(jsonPath("$.id").value(session.userId()))
                .andExpect(jsonPath("$.email").value(email))
                .andExpect(jsonPath("$.roles[0]").value("CUSTOMER"));
    }

    @Test
    void missingTokenIsUnauthorized() throws Exception {
        mvc.perform(get(ME))
                .andExpect(status().isUnauthorized())
                .andExpect(header().string("WWW-Authenticate", "Bearer"))
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    @Test
    void garbageTokenIsUnauthorized() throws Exception {
        expectUnauthorized(callMe("not.a.jwt"));
    }

    @Test
    void tokenSignedWithAnotherKeyIsUnauthorized() throws Exception {
        String publicId = register(uniqueEmail()).userId();
        JwtEncoder foreign = NimbusJwtEncoder
                .withSecretKey(new SecretKeySpec("another-key-another-key-another-key!".getBytes(), "HmacSHA256"))
                .algorithm(MacAlgorithm.HS256).build();

        expectUnauthorized(callMe(token(foreign, publicId, "nova", Instant.now().plus(5, ChronoUnit.MINUTES))));
    }

    @Test
    void expiredTokenIsUnauthorized() throws Exception {
        String publicId = register(uniqueEmail()).userId();

        expectUnauthorized(callMe(token(novaEncoder, publicId, "nova", Instant.now().minus(2, ChronoUnit.MINUTES))));
    }

    @Test
    void tokenFromAnotherIssuerIsUnauthorized() throws Exception {
        String publicId = register(uniqueEmail()).userId();

        expectUnauthorized(callMe(token(novaEncoder, publicId, "someone-else", Instant.now().plus(5, ChronoUnit.MINUTES))));
    }

    @Test
    void tokenOfUnknownUserIsUnauthorized() throws Exception {
        expectUnauthorized(callMe(token(novaEncoder, UUID.randomUUID().toString(), "nova",
                Instant.now().plus(5, ChronoUnit.MINUTES))));
    }

    @Test
    void disablingAnAccountCutsOffItsStillValidAccessToken() throws Exception {
        String email = uniqueEmail();
        Session session = register(email);
        callMe(session.accessToken()).andExpect(status().isOk());

        setStatus(email, "DISABLED");

        expectUnauthorized(callMe(session.accessToken()));
    }

    @Test
    void unknownRouteIsNotFoundForAnAuthenticatedCaller() throws Exception {
        Session session = register(uniqueEmail());

        mvc.perform(get("/api/v1/does-not-exist").header("Authorization", "Bearer " + session.accessToken()))
                .andExpect(status().isNotFound())
                .andExpect(jsonPath("$.code").value("NOT_FOUND"));
    }

    private ResultActions callMe(String accessToken) throws Exception {
        return mvc.perform(get(ME).header("Authorization", "Bearer " + accessToken));
    }

    private static void expectUnauthorized(ResultActions result) throws Exception {
        result.andExpect(status().isUnauthorized())
                .andExpect(jsonPath("$.code").value("UNAUTHORIZED"));
    }

    private static String token(JwtEncoder encoder, String subject, String issuer, Instant expiresAt) {
        JwtClaimsSet claims = JwtClaimsSet.builder()
                .subject(subject)
                .issuer(issuer)
                .issuedAt(expiresAt.minus(15, ChronoUnit.MINUTES))
                .expiresAt(expiresAt)
                .build();
        return encoder.encode(JwtEncoderParameters.from(JwsHeader.with(MacAlgorithm.HS256).build(), claims))
                .getTokenValue();
    }
}
