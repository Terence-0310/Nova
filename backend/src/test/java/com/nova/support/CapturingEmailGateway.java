package com.nova.support;

import java.util.List;
import java.util.concurrent.CopyOnWriteArrayList;
import java.util.concurrent.atomic.AtomicBoolean;
import java.util.regex.Matcher;
import java.util.regex.Pattern;

import com.nova.common.mail.EmailGateway;
import com.nova.common.mail.EmailMessage;

/** Test double for SMTP: keeps every message in memory and can simulate an SMTP outage. */
public class CapturingEmailGateway implements EmailGateway {

    private static final Pattern CODE = Pattern.compile("\\b(\\d{6})\\b");

    private final List<EmailMessage> sent = new CopyOnWriteArrayList<>();
    private final AtomicBoolean down = new AtomicBoolean();

    @Override
    public void send(EmailMessage message) {
        if (down.get()) {
            throw new IllegalStateException("simulated SMTP outage");
        }
        sent.add(message);
    }

    public void setDown(boolean isDown) {
        down.set(isDown);
    }

    public List<EmailMessage> sentTo(String email) {
        return sent.stream().filter(message -> message.to().equals(email)).toList();
    }

    /** The 6-digit code of the most recent email to {@code email}. */
    public String latestCode(String email) {
        List<EmailMessage> messages = sentTo(email);
        if (messages.isEmpty()) {
            throw new AssertionError("No email was sent to " + email);
        }
        Matcher matcher = CODE.matcher(messages.getLast().text());
        if (!matcher.find()) {
            throw new AssertionError("No 6-digit code in the email to " + email);
        }
        return matcher.group(1);
    }
}
