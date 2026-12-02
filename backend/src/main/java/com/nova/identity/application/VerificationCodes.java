package com.nova.identity.application;

import java.nio.charset.StandardCharsets;
import java.security.GeneralSecurityException;
import java.security.MessageDigest;
import java.security.SecureRandom;

import javax.crypto.Mac;
import javax.crypto.SecretKey;
import javax.crypto.spec.SecretKeySpec;

import org.springframework.stereotype.Component;

import com.nova.identity.domain.AccountToken;

/**
 * Generates and hashes one-time numeric codes.
 * <p>
 * A 6-digit code has only 10^6 values, so a plain SHA-256 in the database could be reversed in
 * milliseconds by anyone holding a dump. The stored value is an HMAC keyed by a server secret
 * (derived from the JWT signing key with a separate label, so the two uses never share a key),
 * bound to the user and the purpose: the same digits never hash alike for two users or purposes.
 */
@Component
class VerificationCodes {

    private static final String ALGORITHM = "HmacSHA256";
    private static final byte[] KEY_LABEL = "nova:account-token-hmac:v1".getBytes(StandardCharsets.UTF_8);
    static final int DIGITS = 6;

    private final SecureRandom random = new SecureRandom();
    private final SecretKeySpec key;

    VerificationCodes(SecretKey jwtSigningKey) {
        this.key = new SecretKeySpec(hmac(new SecretKeySpec(jwtSigningKey.getEncoded(), ALGORITHM), KEY_LABEL), ALGORITHM);
    }

    String newCode() {
        return String.format("%06d", random.nextInt(1_000_000));
    }

    byte[] hash(long userId, AccountToken.Purpose purpose, String code) {
        return hmac(key, (purpose.name() + ':' + userId + ':' + code).getBytes(StandardCharsets.UTF_8));
    }

    /** Constant-time comparison (no timing hint about how many leading bytes matched). */
    boolean matches(byte[] stored, long userId, AccountToken.Purpose purpose, String code) {
        return MessageDigest.isEqual(stored, hash(userId, purpose, code));
    }

    private static byte[] hmac(SecretKeySpec key, byte[] data) {
        try {
            Mac mac = Mac.getInstance(ALGORITHM);
            mac.init(key);
            return mac.doFinal(data);
        } catch (GeneralSecurityException ex) {
            throw new IllegalStateException("HmacSHA256 is required by the JVM specification", ex);
        }
    }
}
