package com.fkzfz.wuhan.auth;

import jakarta.validation.constraints.NotBlank;
import jakarta.validation.constraints.Pattern;
import jakarta.validation.constraints.Size;

public final class AuthDtos {
    private AuthDtos() {
    }

    public record RegisterReq(
            @NotBlank(message = "请输入用户名")
            @Pattern(regexp = "^[a-zA-Z0-9_]{3,20}$", message = "用户名需为 3-20 位字母、数字或下划线")
            String username,
            @NotBlank(message = "请输入密码")
            @Size(min = 6, max = 32, message = "密码长度需为 6-32 位")
            String password,
            @Size(max = 24, message = "昵称最多 24 个字")
            String nickname) {
    }

    public record LoginReq(
            @NotBlank(message = "请输入用户名") String username,
            @NotBlank(message = "请输入密码") String password) {
    }

    public record UserView(Long id, String username, String nickname, String role) {
        public static UserView of(User u) {
            return new UserView(u.getId(), u.getUsername(), u.getNickname(), u.getRole());
        }
    }

    public record AuthResp(String token, UserView user) {
    }
}
