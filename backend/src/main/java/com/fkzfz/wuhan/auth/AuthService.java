package com.fkzfz.wuhan.auth;

import com.baomidou.mybatisplus.core.conditions.query.LambdaQueryWrapper;
import com.fkzfz.wuhan.auth.AuthDtos.AuthResp;
import com.fkzfz.wuhan.auth.AuthDtos.LoginReq;
import com.fkzfz.wuhan.auth.AuthDtos.RegisterReq;
import com.fkzfz.wuhan.auth.AuthDtos.UserView;
import com.fkzfz.wuhan.common.BizException;
import com.fkzfz.wuhan.common.JwtService;
import com.fkzfz.wuhan.common.UserContext;
import org.springframework.security.crypto.password.PasswordEncoder;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

@Service
public class AuthService {
    private final UserMapper userMapper;
    private final PasswordEncoder passwordEncoder;
    private final JwtService jwtService;

    public AuthService(UserMapper userMapper, PasswordEncoder passwordEncoder, JwtService jwtService) {
        this.userMapper = userMapper;
        this.passwordEncoder = passwordEncoder;
        this.jwtService = jwtService;
    }

    @Transactional
    public AuthResp register(RegisterReq req) {
        String username = req.username().trim();
        Long exists = userMapper.selectCount(new LambdaQueryWrapper<User>().eq(User::getUsername, username));
        if (exists != null && exists > 0) {
            throw BizException.conflict("用户名已被注册，请更换一个");
        }
        User u = new User();
        u.setUsername(username);
        u.setPasswordHash(passwordEncoder.encode(req.password()));
        String nickname = req.nickname() == null ? "" : req.nickname().trim();
        u.setNickname(nickname.isEmpty() ? username : nickname);
        u.setRole("USER");
        u.setStatus(1);
        userMapper.insert(u);
        return new AuthResp(jwtService.issue(u.getId(), u.getUsername(), u.getRole()), UserView.of(u));
    }

    public AuthResp login(LoginReq req) {
        String username = req.username().trim();
        User u = userMapper.selectOne(new LambdaQueryWrapper<User>().eq(User::getUsername, username));
        if (u == null || !passwordEncoder.matches(req.password(), u.getPasswordHash())) {
            throw BizException.unauthorized("用户名或密码错误");
        }
        if (u.getStatus() == null || u.getStatus() != 1) {
            throw new BizException(403, "账号已被禁用，请联系管理员");
        }
        return new AuthResp(jwtService.issue(u.getId(), u.getUsername(), u.getRole()), UserView.of(u));
    }

    public UserView me() {
        User u = userMapper.selectById(UserContext.uid());
        if (u == null) {
            throw BizException.unauthorized("账号不存在或已失效");
        }
        return UserView.of(u);
    }
}
