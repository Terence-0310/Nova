package com.nova.identity.application;

/** Inputs of the identity use cases (already validated for shape by the web layer). */
public final class Commands {

    private Commands() {
    }

    public record Register(String email, String password, String fullName, String phone, String deviceLabel) {
    }

    public record Login(String email, String password, String deviceLabel) {
    }
}
