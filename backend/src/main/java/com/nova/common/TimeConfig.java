package com.nova.common;

import java.time.Clock;
import java.time.Duration;

import org.springframework.context.annotation.Bean;
import org.springframework.context.annotation.Configuration;

/** Single source of "now" for the application, so time-dependent rules can be tested. */
@Configuration
class TimeConfig {

    /** PostgreSQL timestamptz keeps microseconds. */
    static final Duration DATABASE_PRECISION = Duration.ofNanos(1_000);

    /**
     * Ticks in whole microseconds, the precision of timestamptz. Otherwise an instant written to the
     * database is rounded (possibly up) and no longer equals the value the application compared with
     * — e.g. a 60-second cooldown would still be "running" at exactly 60 seconds.
     */
    @Bean
    Clock clock() {
        return Clock.tick(Clock.systemUTC(), DATABASE_PRECISION);
    }
}
