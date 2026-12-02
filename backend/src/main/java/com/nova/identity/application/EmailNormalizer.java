package com.nova.identity.application;

import java.util.Locale;

/** users_email_lowercase_ck stores emails lower-case; every lookup must normalize the same way. */
final class EmailNormalizer {

    private EmailNormalizer() {
    }

    static String normalize(String email) {
        return email == null ? null : email.strip().toLowerCase(Locale.ROOT);
    }
}
