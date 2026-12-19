package com.fkzfz.wuhan.common;

import io.jsonwebtoken.Claims;
import jakarta.servlet.http.HttpServletRequest;
import jakarta.servlet.http.HttpServletResponse;
import org.springframework.stereotype.Component;
import org.springframework.web.servlet.HandlerInterceptor;

@Component
public class AuthInterceptor implements HandlerInterceptor {
    private final JwtService jwtService;

    public AuthInterceptor(JwtService jwtService) {
        this.jwtService = jwtService;
    }

    @Override
    public boolean preHandle(HttpServletRequest request, HttpServletResponse response, Object handler) {
        if ("OPTIONS".equalsIgnoreCase(request.getMethod())) {
            return true;
        }
        String header = request.getHeader("Authorization");
        if (header == null || !header.startsWith("Bearer ")) {
            throw BizException.unauthorized("未登录或登录已过期");
        }
        try {
            Claims claims = jwtService.parse(header.substring(7).trim());
            long uid = Long.parseLong(claims.getSubject());
            String username = String.valueOf(claims.get("username"));
            String role = String.valueOf(claims.get("role"));
            UserContext.set(new UserContext.Principal(uid, username, role));
            return true;
        } catch (Exception e) {
            throw BizException.unauthorized("登录凭证无效或已过期，请重新登录");
        }
    }

    @Override
    public void afterCompletion(HttpServletRequest request, HttpServletResponse response,
                                Object handler, Exception ex) {
        UserContext.clear();
    }
}
