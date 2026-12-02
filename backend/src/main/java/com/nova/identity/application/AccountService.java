package com.nova.identity.application;

import java.util.Optional;
import java.util.UUID;

import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

import com.nova.common.error.BusinessException;
import com.nova.common.error.ErrorCode;
import com.nova.common.security.AuthenticatedUser;
import com.nova.common.security.AuthenticatedUserLoader;
import com.nova.identity.domain.UserRepository;

/** Read side of the account, and the identity module's implementation of {@link AuthenticatedUserLoader}. */
@Service
public class AccountService implements AuthenticatedUserLoader {

    private final UserRepository users;

    AccountService(UserRepository users) {
        this.users = users;
    }

    @Override
    @Transactional(readOnly = true)
    public Optional<AuthenticatedUser> loadActive(UUID publicId) {
        return users.findByPublicId(publicId)
                .filter(user -> user.getStatus().canSignIn())
                .map(user -> new AuthenticatedUser(user.getId(), user.getPublicId(), user.getEmail(), user.roleCodes()));
    }

    @Transactional(readOnly = true)
    public UserProfile profile(long userId) {
        return users.findWithRolesById(userId)
                .map(UserProfile::of)
                .orElseThrow(() -> new BusinessException(ErrorCode.NOT_FOUND));
    }
}
