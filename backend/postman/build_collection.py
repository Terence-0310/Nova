"""Generates the Nova Postman collection (v2.1) from readable Python definitions.

    python backend/postman/build_collection.py

Each request carries pm.test assertions, so the whole collection is a regression suite:
    npx newman run backend/postman/Nova-API.postman_collection.json -e backend/postman/Nova-local.postman_environment.json
Requests are chained through collection variables; run the folders in order.
"""
import json
import pathlib

HERE = pathlib.Path(__file__).parent
JSON_HEADER = [{"key": "Content-Type", "value": "application/json"}]

# Shared assertions, injected at collection level (run after every request).
COMMON_TESTS = r"""
pm.test('[common] response time < 2000 ms', () => pm.expect(pm.response.responseTime).to.be.below(2000));
if (pm.response.code >= 400) {
    pm.test('[common] error body is a problem+json with code, detail, instance, timestamp', () => {
        const body = pm.response.json();
        pm.expect(body).to.include.keys('status', 'code', 'detail', 'instance', 'timestamp');
        pm.expect(body.status).to.eql(pm.response.code);
    });
}
"""

HELPERS = r"""
// Helpers for every test script of this collection. A factory taking the caller's own `pm`:
// each script runs with its own pm/variable scope, and writes through another script's pm are lost.
utils = (pm) => ({
    expectError(status, code) {
        pm.test(`status ${status} / code ${code}`, () => {
            pm.response.to.have.status(status);
            pm.expect(pm.response.json().code).to.eql(code);
        });
    },
    saveSession(prefix) {
        const body = pm.response.json();
        pm.collectionVariables.set(prefix + 'AccessToken', body.accessToken);
        pm.collectionVariables.set(prefix + 'RefreshToken', body.refreshToken);
    },
    expectSession() {
        pm.test('token pair + user returned, never cached', () => {
            const body = pm.response.json();
            pm.expect(body.tokenType).to.eql('Bearer');
            pm.expect(body.accessToken.split('.')).to.have.lengthOf(3);
            pm.expect(body.refreshToken).to.match(/^[A-Za-z0-9_-]{43}$/);
            pm.expect(new Date(body.accessTokenExpiresAt) > new Date()).to.be.true;
            pm.expect(new Date(body.refreshTokenExpiresAt) > new Date(body.accessTokenExpiresAt)).to.be.true;
            pm.expect(body.user.id).to.match(/^[0-9a-f-]{36}$/);
            pm.expect(pm.response.headers.get('Cache-Control')).to.eql('no-store');
        });
    }
});
"""


def request(name, method, path, body=None, tests="", prerequest="", auth=None, description="", base="{{baseUrl}}"):
    raw_path, _, query = path.partition("?")
    url = {"raw": base + path, "host": [base], "path": [p for p in raw_path.split("/") if p]}
    if query:
        url["query"] = [{"key": k, "value": v} for k, _, v in (pair.partition("=") for pair in query.split("&"))]
    req = {
        "method": method,
        "header": list(JSON_HEADER) if body is not None else [],
        "url": url,
        "description": description,
    }
    if body is not None:
        req["body"] = {"mode": "raw", "raw": body, "options": {"raw": {"language": "json"}}}
    if auth:
        req["auth"] = {"type": "bearer", "bearer": [{"key": "token", "value": auth, "type": "string"}]}
    else:
        req["auth"] = {"type": "noauth"}
    events = []
    if prerequest:
        events.append({"listen": "prerequest", "script": {"type": "text/javascript", "exec": prerequest.strip().splitlines()}})
    if tests:
        events.append({"listen": "test", "script": {"type": "text/javascript", "exec": tests.strip().splitlines()}})
    return {"name": name, "event": events, "request": req}


def folder(name, description, items):
    return {"name": name, "description": description, "item": items}


health = folder("00 Health", "Ứng dụng và database sẵn sàng.", [
    request("Health", "GET", "/actuator/health", tests="""
pm.test('status 200 and UP', () => {
    pm.response.to.have.status(200);
    pm.expect(pm.response.json().status).to.eql('UP');
});
"""),
])

register = folder("01 Register", "Đăng ký khách hàng mới. Email ngẫu nhiên mỗi lần chạy nên collection chạy lại được nhiều lần.", [
    request("Register - success (201)", "POST", "/api/v1/auth/register",
            body='{\n  "email": "  {{newEmail}}  ",\n  "password": "{{newPassword}}",\n  "fullName": "Postman Tester",\n  "deviceLabel": "Postman"\n}',
            prerequest="""
pm.collectionVariables.set('newEmail', `postman.${Date.now()}@example.com`);
pm.collectionVariables.set('newPassword', 'Postman123');
""",
            tests="""
pm.test('status 201', () => pm.response.to.have.status(201));
utils(pm).expectSession();
pm.test('new customer is PENDING_VERIFICATION with role CUSTOMER, email trimmed', () => {
    const user = pm.response.json().user;
    pm.expect(user.email).to.eql(pm.collectionVariables.get('newEmail'));
    pm.expect(user.status).to.eql('PENDING_VERIFICATION');
    pm.expect(user.emailVerified).to.be.false;
    pm.expect(user.roles).to.eql(['CUSTOMER']);
});
pm.test('internal numeric id is never exposed', () => pm.expect(pm.response.text()).to.not.match(/"id":\\s*\\d+[,}]/));
utils(pm).saveSession('new');
pm.collectionVariables.set('newUserId', pm.response.json().user.id);
"""),
    request("Register - duplicate email, other case (409)", "POST", "/api/v1/auth/register",
            body='{\n  "email": "{{newEmailUpper}}",\n  "password": "Another123",\n  "fullName": "Duplicate"\n}',
            prerequest="pm.collectionVariables.set('newEmailUpper', pm.collectionVariables.get('newEmail').toUpperCase());",
            tests="utils(pm).expectError(409, 'EMAIL_ALREADY_USED');"),
    request("Register - invalid fields (400)", "POST", "/api/v1/auth/register",
            body='{\n  "email": "not-an-email",\n  "password": "short",\n  "fullName": "  ",\n  "phone": "12ab"\n}',
            tests="""
utils(pm).expectError(400, 'VALIDATION_FAILED');
pm.test('every invalid field is reported', () => {
    const fields = pm.response.json().errors.map(e => e.field).sort();
    pm.expect(fields).to.eql(['email', 'fullName', 'password', 'phone']);
});
"""),
    request("Register - password without digit (400)", "POST", "/api/v1/auth/register",
            body='{\n  "email": "weak.{{$timestamp}}@example.com",\n  "password": "onlyletters",\n  "fullName": "Weak"\n}',
            tests="""
utils(pm).expectError(400, 'VALIDATION_FAILED');
pm.test('error is on password', () => pm.expect(pm.response.json().errors[0].field).to.eql('password'));
"""),
    request("Register - malformed JSON (400)", "POST", "/api/v1/auth/register",
            body='{ "email": ',
            tests="utils(pm).expectError(400, 'MALFORMED_REQUEST');"),
])

login = folder("02 Login", "Đăng nhập: tài khoản demo (seed nova_dev, mật khẩu NovaDemo@2026) và các trường hợp lỗi.", [
    request("Login - demo customer (200)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "{{customerEmail}}",\n  "password": "{{demoPassword}}",\n  "deviceLabel": "Postman"\n}',
            tests="""
pm.test('status 200', () => pm.response.to.have.status(200));
utils(pm).expectSession();
pm.test('ACTIVE customer', () => {
    const user = pm.response.json().user;
    pm.expect(user.status).to.eql('ACTIVE');
    pm.expect(user.roles).to.eql(['CUSTOMER']);
});
utils(pm).saveSession('customer');
"""),
    request("Login - demo platform admin (200)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "{{adminEmail}}",\n  "password": "{{demoPassword}}"\n}',
            tests="""
pm.test('status 200', () => pm.response.to.have.status(200));
pm.test('role PLATFORM_ADMIN', () => pm.expect(pm.response.json().user.roles).to.include('PLATFORM_ADMIN'));
utils(pm).saveSession('admin');
"""),
    request("Login - email with spaces and upper case (200)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "  {{newEmailUpper}} ",\n  "password": "{{newPassword}}"\n}',
            tests="""
pm.test('status 200 (email is normalized)', () => pm.response.to.have.status(200));
pm.test('same account as registered', () => pm.expect(pm.response.json().user.id).to.eql(pm.collectionVariables.get('newUserId')));
"""),
    request("Login - wrong password (401)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "{{newEmail}}",\n  "password": "Wrong12345"\n}',
            tests="""
utils(pm).expectError(401, 'INVALID_CREDENTIALS');
pm.collectionVariables.set('wrongPasswordDetail', pm.response.json().detail);
"""),
    request("Login - unknown email, same answer (401)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "nobody.{{$timestamp}}@example.com",\n  "password": "Whatever123"\n}',
            tests="""
utils(pm).expectError(401, 'INVALID_CREDENTIALS');
pm.test('indistinguishable from a wrong password', () =>
    pm.expect(pm.response.json().detail).to.eql(pm.collectionVariables.get('wrongPasswordDetail')));
"""),
    request("Login - pending verification account (200)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "{{pendingEmail}}",\n  "password": "{{demoPassword}}"\n}',
            tests="""
pm.test('status 200', () => pm.response.to.have.status(200));
pm.test('status PENDING_VERIFICATION', () => pm.expect(pm.response.json().user.status).to.eql('PENDING_VERIFICATION'));
"""),
    request("Login - locked account (403)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "{{lockedEmail}}",\n  "password": "{{demoPassword}}"\n}',
            tests="utils(pm).expectError(403, 'ACCOUNT_LOCKED');"),
    request("Login - missing fields (400)", "POST", "/api/v1/auth/login",
            body='{}',
            tests="""
utils(pm).expectError(400, 'VALIDATION_FAILED');
pm.test('email and password reported', () =>
    pm.expect(pm.response.json().errors.map(e => e.field).sort()).to.eql(['email', 'password']));
"""),
])

me = folder("03 Me", "GET /users/me — cần access token.", [
    request("Me - customer token (200)", "GET", "/api/v1/users/me", auth="{{customerAccessToken}}",
            tests="""
pm.test('status 200', () => pm.response.to.have.status(200));
pm.test('profile of the caller', () => {
    const me = pm.response.json();
    pm.expect(me.email).to.eql(pm.variables.get('customerEmail'));
    pm.expect(me.roles).to.eql(['CUSTOMER']);
    pm.expect(me).to.not.have.property('passwordHash');
});
"""),
    request("Me - no token (401)", "GET", "/api/v1/users/me",
            tests="""
utils(pm).expectError(401, 'UNAUTHORIZED');
pm.test('WWW-Authenticate: Bearer', () => pm.expect(pm.response.headers.get('WWW-Authenticate')).to.eql('Bearer'));
"""),
    request("Me - tampered token (401)", "GET", "/api/v1/users/me", auth="{{customerAccessToken}}x",
            tests="utils(pm).expectError(401, 'UNAUTHORIZED');"),
    request("Unknown route with token (404)", "GET", "/api/v1/does-not-exist", auth="{{customerAccessToken}}",
            tests="utils(pm).expectError(404, 'NOT_FOUND');"),
])

refresh = folder("04 Refresh", "Xoay vòng refresh token và phát hiện dùng lại token cũ (thu hồi cả phiên).", [
    request("Refresh - rotate (200)", "POST", "/api/v1/auth/refresh",
            body='{\n  "refreshToken": "{{newRefreshToken}}"\n}',
            prerequest="pm.collectionVariables.set('rotatedRefreshToken', pm.collectionVariables.get('newRefreshToken'));",
            tests="""
pm.test('status 200', () => pm.response.to.have.status(200));
utils(pm).expectSession();
pm.test('a new refresh token is issued', () =>
    pm.expect(pm.response.json().refreshToken).to.not.eql(pm.collectionVariables.get('rotatedRefreshToken')));
utils(pm).saveSession('new');
"""),
    request("Refresh - new access token works (200)", "GET", "/api/v1/users/me", auth="{{newAccessToken}}",
            tests="pm.test('status 200', () => pm.response.to.have.status(200));"),
    request("Refresh - reuse the rotated token (401)", "POST", "/api/v1/auth/refresh",
            body='{\n  "refreshToken": "{{rotatedRefreshToken}}"\n}',
            tests="utils(pm).expectError(401, 'REFRESH_TOKEN_REUSED');"),
    request("Refresh - successor revoked by reuse detection (401)", "POST", "/api/v1/auth/refresh",
            body='{\n  "refreshToken": "{{newRefreshToken}}"\n}',
            tests="utils(pm).expectError(401, 'INVALID_REFRESH_TOKEN');"),
    request("Refresh - unknown token (401)", "POST", "/api/v1/auth/refresh",
            body='{\n  "refreshToken": "never-issued-never-issued-never-issued-0000"\n}',
            tests="utils(pm).expectError(401, 'INVALID_REFRESH_TOKEN');"),
    request("Refresh - empty token (400)", "POST", "/api/v1/auth/refresh",
            body='{\n  "refreshToken": ""\n}',
            tests="utils(pm).expectError(400, 'VALIDATION_FAILED');"),
])

logout = folder("05 Logout", "Đăng xuất thu hồi phiên của token đó; idempotent.", [
    request("Login - new session for logout (200)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "{{newEmail}}",\n  "password": "{{newPassword}}"\n}',
            tests="""
pm.test('status 200', () => pm.response.to.have.status(200));
utils(pm).saveSession('new');
"""),
    request("Logout (204)", "POST", "/api/v1/auth/logout",
            body='{\n  "refreshToken": "{{newRefreshToken}}"\n}',
            tests="pm.test('status 204', () => pm.response.to.have.status(204));"),
    request("Logout - again, idempotent (204)", "POST", "/api/v1/auth/logout",
            body='{\n  "refreshToken": "{{newRefreshToken}}"\n}',
            tests="pm.test('status 204', () => pm.response.to.have.status(204));"),
    request("Refresh - after logout (401)", "POST", "/api/v1/auth/refresh",
            body='{\n  "refreshToken": "{{newRefreshToken}}"\n}',
            tests="utils(pm).expectError(401, 'INVALID_REFRESH_TOKEN');"),
    request("Refresh - other session still alive (200)", "POST", "/api/v1/auth/refresh",
            body='{\n  "refreshToken": "{{customerRefreshToken}}"\n}',
            tests="""
pm.test('status 200: logging out one device does not end the others', () => pm.response.to.have.status(200));
utils(pm).saveSession('customer');
"""),
])

lockout = folder("06 Brute-force lockout", "Sai mật khẩu 5 lần → tài khoản tạm khóa 15 phút, kể cả khi nhập đúng.", [
    request("Register - lockout victim (201)", "POST", "/api/v1/auth/register",
            body='{\n  "email": "{{lockEmail}}",\n  "password": "Postman123",\n  "fullName": "Lockout Victim"\n}',
            prerequest="""
pm.collectionVariables.set('lockEmail', `postman.lock.${Date.now()}@example.com`);
pm.collectionVariables.set('lockAttempt', 0);
""",
            tests="pm.test('status 201', () => pm.response.to.have.status(201));"),
    request("Login - wrong password x5 (401)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "{{lockEmail}}",\n  "password": "Wrong12345"\n}',
            tests="""
const attempt = Number(pm.collectionVariables.get('lockAttempt')) + 1;
pm.collectionVariables.set('lockAttempt', attempt);
utils(pm).expectError(401, 'INVALID_CREDENTIALS');
if (attempt < 5) {
    pm.execution.setNextRequest('Login - wrong password x5 (401)');   // loop until 5 failures
}
"""),
    request("Login - right password while locked (423)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "{{lockEmail}}",\n  "password": "Postman123"\n}',
            tests="""
utils(pm).expectError(423, 'ACCOUNT_TEMPORARILY_LOCKED');
pm.test('lockedUntil is about 15 minutes ahead', () => {
    const minutes = (new Date(pm.response.json().lockedUntil) - new Date()) / 60000;
    pm.expect(minutes).to.be.within(13, 16);
});
"""),
])

ADDRESS_HOME = ('{\n  "label": "  Nhà  ",\n  "recipientName": "Postman Tester",\n  "recipientPhone": " 0901234567 ",\n'
                '  "province": "Thành phố Hồ Chí Minh",\n  "ward": "Phường Bến Thành",\n  "addressLine": "12 Lê Lợi"\n}')
ADDRESS_OFFICE = ('{\n  "label": "Công ty",\n  "recipientName": "Postman Tester",\n  "recipientPhone": "+84987654321",\n'
                  '  "province": "Thành phố Hà Nội",\n  "ward": "Phường Hoàn Kiếm",\n  "addressLine": "1 Tràng Tiền",\n'
                  '  "isDefault": true\n}')
ADDRESS_HOME_EDITED = ('{\n  "label": "Nhà mới",\n  "recipientName": "Người Nhận Mới",\n  "recipientPhone": "0912345678",\n'
                       '  "province": "Thành phố Đà Nẵng",\n  "ward": "Phường Hải Châu",\n  "addressLine": "99 Bạch Đằng"\n}')
BOOK = "/api/v1/users/me/addresses"

addresses = folder("07 Addresses", "Sổ địa chỉ của chính người gọi (bước 02.2). Dùng user Postman tạo mới mỗi lần chạy.", [
    request("Login - address owner (200)", "POST", "/api/v1/auth/login",
            body='{\n  "email": "{{newEmail}}",\n  "password": "{{newPassword}}"\n}',
            tests="""
pm.test('status 200', () => pm.response.to.have.status(200));
utils(pm).saveSession('addr');
"""),
    request("List - empty book (200)", "GET", BOOK, auth="{{addrAccessToken}}",
            tests="""
pm.test('status 200 and empty list', () => {
    pm.response.to.have.status(200);
    pm.expect(pm.response.json()).to.eql([]);
});
"""),
    request("Add - first address becomes default (201)", "POST", BOOK, body=ADDRESS_HOME, auth="{{addrAccessToken}}",
            tests="""
pm.test('status 201 with Location', () => {
    pm.response.to.have.status(201);
    pm.expect(pm.response.headers.get('Location')).to.eql('/api/v1/users/me/addresses/' + pm.response.json().id);
});
pm.test('default, fields trimmed', () => {
    const a = pm.response.json();
    pm.expect(a.isDefault).to.be.true;
    pm.expect(a.label).to.eql('Nhà');
    pm.expect(a.recipientPhone).to.eql('0901234567');
});
pm.collectionVariables.set('homeAddressId', pm.response.json().id);
"""),
    request("Add - second with isDefault=true takes over (201)", "POST", BOOK, body=ADDRESS_OFFICE, auth="{{addrAccessToken}}",
            tests="""
pm.test('status 201 and default', () => {
    pm.response.to.have.status(201);
    pm.expect(pm.response.json().isDefault).to.be.true;
});
pm.collectionVariables.set('officeAddressId', pm.response.json().id);
"""),
    request("List - exactly one default, listed first (200)", "GET", BOOK, auth="{{addrAccessToken}}",
            tests="""
pm.test('two addresses, office is the only default and comes first', () => {
    const list = pm.response.json();
    pm.expect(list).to.have.lengthOf(2);
    pm.expect(list.filter(a => a.isDefault)).to.have.lengthOf(1);
    pm.expect(list[0].id).to.eql(Number(pm.collectionVariables.get('officeAddressId')));
});
"""),
    request("Update - home address (200)", "PUT", BOOK + "/{{homeAddressId}}", body=ADDRESS_HOME_EDITED,
            auth="{{addrAccessToken}}",
            tests="""
pm.test('status 200', () => pm.response.to.have.status(200));
pm.test('content replaced, default flag untouched', () => {
    const a = pm.response.json();
    pm.expect(a.label).to.eql('Nhà mới');
    pm.expect(a.province).to.eql('Thành phố Đà Nẵng');
    pm.expect(a.isDefault).to.be.false;
});
"""),
    request("Set default - home (200)", "POST", BOOK + "/{{homeAddressId}}/default", auth="{{addrAccessToken}}",
            tests="""
pm.test('status 200 and default', () => {
    pm.response.to.have.status(200);
    pm.expect(pm.response.json().isDefault).to.be.true;
});
"""),
    request("Set default - home again, idempotent (200)", "POST", BOOK + "/{{homeAddressId}}/default",
            auth="{{addrAccessToken}}",
            tests="pm.test('status 200', () => pm.response.to.have.status(200));"),
    request("Get - office no longer default (200)", "GET", BOOK + "/{{officeAddressId}}", auth="{{addrAccessToken}}",
            tests="""
pm.test('status 200 and not default', () => {
    pm.response.to.have.status(200);
    pm.expect(pm.response.json().isDefault).to.be.false;
});
"""),
    request("Isolation - another user cannot read it (404)", "GET", BOOK + "/{{homeAddressId}}",
            auth="{{customerAccessToken}}",
            tests="utils(pm).expectError(404, 'NOT_FOUND');"),
    request("Isolation - another user cannot delete it (404)", "DELETE", BOOK + "/{{homeAddressId}}",
            auth="{{customerAccessToken}}",
            tests="utils(pm).expectError(404, 'NOT_FOUND');"),
    request("Add - invalid fields (400)", "POST", BOOK,
            body='{\n  "recipientName": " ",\n  "recipientPhone": "09-123",\n  "province": "",\n  "addressLine": ""\n}',
            auth="{{addrAccessToken}}",
            tests="""
utils(pm).expectError(400, 'VALIDATION_FAILED');
pm.test('every invalid field is reported', () =>
    pm.expect(pm.response.json().errors.map(e => e.field).sort())
        .to.eql(['addressLine', 'province', 'recipientName', 'recipientPhone', 'ward']));
"""),
    request("Get - non-numeric id (400)", "GET", BOOK + "/abc", auth="{{addrAccessToken}}",
            tests="utils(pm).expectError(400, 'MALFORMED_REQUEST');"),
    request("List - no token (401)", "GET", BOOK,
            tests="utils(pm).expectError(401, 'UNAUTHORIZED');"),
    request("Delete - default home (204)", "DELETE", BOOK + "/{{homeAddressId}}", auth="{{addrAccessToken}}",
            tests="pm.test('status 204', () => pm.response.to.have.status(204));"),
    request("List - remaining address promoted to default (200)", "GET", BOOK, auth="{{addrAccessToken}}",
            tests="""
pm.test('one address left and it is the default', () => {
    const list = pm.response.json();
    pm.expect(list).to.have.lengthOf(1);
    pm.expect(list[0].id).to.eql(Number(pm.collectionVariables.get('officeAddressId')));
    pm.expect(list[0].isDefault).to.be.true;
});
"""),
    request("Delete - already deleted (404)", "DELETE", BOOK + "/{{homeAddressId}}", auth="{{addrAccessToken}}",
            tests="utils(pm).expectError(404, 'NOT_FOUND');"),
])

VERIFY = "/api/v1/users/me/email-verification"

email_verification = folder("08 Email verification",
    "Xác thực email bằng mã 6 số (bước 02.3). Mail đi qua SMTP thật tới Mailpit; Postman đọc mã qua API của Mailpit.", [
    request("Register - verification user (201)", "POST", "/api/v1/auth/register",
            body='{\n  "email": "{{verifyEmail}}",\n  "password": "Postman123",\n  "fullName": "Postman Verify"\n}',
            prerequest="pm.collectionVariables.set('verifyEmail', `postman.verify.${Date.now()}@example.com`);",
            tests="""
pm.test('status 201, not verified yet', () => {
    pm.response.to.have.status(201);
    pm.expect(pm.response.json().user.status).to.eql('PENDING_VERIFICATION');
    pm.expect(pm.response.json().user.emailVerified).to.be.false;
});
utils(pm).saveSession('verify');
pm.collectionVariables.set('mailPolls', 0);
"""),
    request("Mailpit - find the verification email (200)", "GET", "/api/v1/search?query=to:{{verifyEmail}}",
            base="{{mailpitUrl}}",
            prerequest="setTimeout(() => {}, 300);   // mail is sent asynchronously after commit",
            tests="""
const found = pm.response.json().messages || [];
const polls = Number(pm.collectionVariables.get('mailPolls')) + 1;
pm.collectionVariables.set('mailPolls', polls);
if (found.length === 0 && polls < 15) {
    pm.execution.setNextRequest('Mailpit - find the verification email (200)');   // poll until delivered
} else {
    pm.test('exactly one email, Nova subject', () => {
        pm.expect(found).to.have.lengthOf(1);
        pm.expect(found[0].Subject).to.eql('Mã xác thực email Nova');
    });
    pm.collectionVariables.set('mailId', found[0].ID);
}
"""),
    request("Mailpit - read the code (200)", "GET", "/api/v1/message/{{mailId}}", base="{{mailpitUrl}}",
            tests="""
const mail = pm.response.json();
const code = (mail.Text.match(/[0-9]{6}/) || [])[0];   // the text body holds exactly one 6-digit number
pm.test('6-digit code in text and HTML, sent by Nova', () => {
    pm.expect(code).to.match(/^[0-9]{6}$/);
    pm.expect(mail.HTML).to.include(code);
    pm.expect(mail.From.Name).to.eql('Nova');
});
pm.collectionVariables.set('verifyCode', code);
pm.collectionVariables.set('wrongCode', code === '000000' ? '111111' : '000000');
"""),
    request("Confirm - wrong code (422)", "POST", VERIFY + "/confirm", body='{\n  "code": "{{wrongCode}}"\n}',
            auth="{{verifyAccessToken}}",
            tests="""
utils(pm).expectError(422, 'VERIFICATION_CODE_INVALID');
pm.test('4 attempts left', () => pm.expect(pm.response.json().remainingAttempts).to.eql(4));
"""),
    request("Resend - too soon (429)", "POST", VERIFY, auth="{{verifyAccessToken}}",
            tests="""
utils(pm).expectError(429, 'RATE_LIMITED');
pm.test('Retry-After header matches the body', () => {
    const seconds = pm.response.json().retryAfterSeconds;
    pm.expect(seconds).to.be.within(1, 60);
    pm.expect(pm.response.headers.get('Retry-After')).to.eql(String(seconds));
});
"""),
    request("Confirm - not 6 digits (400)", "POST", VERIFY + "/confirm", body='{\n  "code": "12ab"\n}',
            auth="{{verifyAccessToken}}",
            tests="utils(pm).expectError(400, 'VALIDATION_FAILED');"),
    request("Confirm - no token (401)", "POST", VERIFY + "/confirm", body='{\n  "code": "{{verifyCode}}"\n}',
            tests="utils(pm).expectError(401, 'UNAUTHORIZED');"),
    request("Confirm - right code (200)", "POST", VERIFY + "/confirm", body='{\n  "code": "{{verifyCode}}"\n}',
            auth="{{verifyAccessToken}}",
            tests="""
pm.test('status 200: verified and ACTIVE', () => {
    pm.response.to.have.status(200);
    pm.expect(pm.response.json().emailVerified).to.be.true;
    pm.expect(pm.response.json().status).to.eql('ACTIVE');
});
"""),
    request("Confirm - again (409)", "POST", VERIFY + "/confirm", body='{\n  "code": "{{verifyCode}}"\n}',
            auth="{{verifyAccessToken}}",
            tests="utils(pm).expectError(409, 'EMAIL_ALREADY_VERIFIED');"),
    request("Me - shows verified (200)", "GET", "/api/v1/users/me", auth="{{verifyAccessToken}}",
            tests="""
pm.test('emailVerified true', () => {
    pm.response.to.have.status(200);
    pm.expect(pm.response.json().emailVerified).to.be.true;
});
"""),
    request("Resend - demo customer already verified (409)", "POST", VERIFY, auth="{{customerAccessToken}}",
            tests="utils(pm).expectError(409, 'EMAIL_ALREADY_VERIFIED');"),
])

collection = {
    "info": {
        "name": "Nova API",
        "description": "Nova v3.0 Marketplace — Phase 02 backend. Bước 02.1: Identity & Auth · Bước 02.2: Sổ địa chỉ · Bước 02.3: Xác thực email.\n\n"
                       "Chạy toàn bộ (database nova_api_test seed mới + Mailpit + app + newman): scripts/test-api.ps1. "
                       "Chạy tay: app trên database đã seed + Mailpit đang chạy, Run collection với environment Nova local. "
                       "Không chạy collection vào nova_dev: nó tạo user mới mỗi lần chạy.\n\n"
                       "Mọi lỗi trả về `application/problem+json` có `code` ổn định — client rẽ nhánh theo `code`.",
        "schema": "https://schema.getpostman.com/json/collection/v2.1.0/collection.json",
    },
    "event": [
        {"listen": "test", "script": {"type": "text/javascript", "exec": (HELPERS + COMMON_TESTS).strip().splitlines()}},
    ],
    "variable": [{"key": k, "value": ""} for k in [
        "newEmail", "newEmailUpper", "newPassword", "newUserId", "newAccessToken", "newRefreshToken",
        "rotatedRefreshToken", "customerAccessToken", "customerRefreshToken", "adminAccessToken",
        "adminRefreshToken", "wrongPasswordDetail", "lockEmail", "lockAttempt",
        "addrAccessToken", "addrRefreshToken", "homeAddressId", "officeAddressId",
        "verifyEmail", "verifyAccessToken", "verifyRefreshToken", "mailPolls", "mailId", "verifyCode", "wrongCode"]],
    "item": [health, register, login, me, refresh, logout, lockout, addresses, email_verification],
}

environment = {
    "name": "Nova local",
    "values": [
        {"key": "baseUrl", "value": "http://localhost:8080", "enabled": True},
        {"key": "demoPassword", "value": "NovaDemo@2026", "enabled": True},
        {"key": "customerEmail", "value": "an.nguyen@example.com", "enabled": True},
        {"key": "adminEmail", "value": "admin@nova.example.com", "enabled": True},
        {"key": "pendingEmail", "value": "new.user@example.com", "enabled": True},
        {"key": "lockedEmail", "value": "locked.user@example.com", "enabled": True},
        {"key": "mailpitUrl", "value": "http://127.0.0.1:8026", "enabled": True},
    ],
}

(HERE / "Nova-API.postman_collection.json").write_text(json.dumps(collection, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
(HERE / "Nova-local.postman_environment.json").write_text(json.dumps(environment, ensure_ascii=False, indent=2) + "\n", encoding="utf-8")
print("written", sum(len(f["item"]) for f in collection["item"]), "requests")
