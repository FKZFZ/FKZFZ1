package com.fkzfz.wuhan.common;

public final class UserContext {
    public record Principal(long userId, String username, String role) {
    }

    private static final ThreadLocal<Principal> HOLDER = new ThreadLocal<>();

    private UserContext() {
    }

    public static void set(Principal p) {
        HOLDER.set(p);
    }

    public static Principal get() {
        return HOLDER.get();
    }

    public static long uid() {
        Principal p = HOLDER.get();
        if (p == null) {
            throw BizException.unauthorized("未登录或登录已过期");
        }
        return p.userId();
    }

    public static void clear() {
        HOLDER.remove();
    }
}
