package com.nova.common.mail;

/** Delivers an email synchronously. Implementations throw on failure; {@link MailDispatcher} decides what to do. */
public interface EmailGateway {

    void send(EmailMessage message);
}
