package com.nova;

import java.util.TimeZone;

import org.springframework.boot.SpringApplication;
import org.springframework.boot.autoconfigure.SpringBootApplication;
import org.springframework.boot.context.properties.ConfigurationPropertiesScan;

@SpringBootApplication
@ConfigurationPropertiesScan
public class NovaApplication {

    public static void main(String[] args) {
        // All time is UTC (backend-handoff §1). The JDBC driver sends the JVM zone to PostgreSQL at connect
        // time, and legacy aliases such as Asia/Saigon are rejected by the server.
        TimeZone.setDefault(TimeZone.getTimeZone("UTC"));
        SpringApplication.run(NovaApplication.class, args);
    }
}
