-- Phân quyền rõ ràng: cột User.role chỉ nhận các vai trò khai báo trong src/lib/auth/permissions.ts (ROLES).
-- Chỉ thêm ràng buộc, không đổi dữ liệu. Giá trị lạ (nếu có, từ dữ liệu cũ) được đưa về USER trước để không cấp nhầm quyền.
UPDATE "User" SET "role" = 'USER' WHERE "role" NOT IN ('USER', 'ADMIN');
ALTER TABLE "User" ADD CONSTRAINT "User_role_check" CHECK ("role" IN ('USER', 'ADMIN'));
