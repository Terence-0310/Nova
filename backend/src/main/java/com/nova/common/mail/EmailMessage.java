package com.nova.common.mail;

/** One outgoing email: a plain-text body (always) and an HTML alternative. */
public record EmailMessage(String to, String subject, String text, String html) {
}
