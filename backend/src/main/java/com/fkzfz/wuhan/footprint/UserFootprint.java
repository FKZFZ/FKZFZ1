package com.fkzfz.wuhan.footprint;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

import java.time.LocalDateTime;

@TableName("user_footprint")
public class UserFootprint {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long userId;
    private String spotId;
    private String note;
    private LocalDateTime visitedAt;
    private String stampCode;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getUserId() { return userId; }
    public void setUserId(Long userId) { this.userId = userId; }
    public String getSpotId() { return spotId; }
    public void setSpotId(String spotId) { this.spotId = spotId; }
    public String getNote() { return note; }
    public void setNote(String note) { this.note = note; }
    public LocalDateTime getVisitedAt() { return visitedAt; }
    public void setVisitedAt(LocalDateTime visitedAt) { this.visitedAt = visitedAt; }
    public String getStampCode() { return stampCode; }
    public void setStampCode(String stampCode) { this.stampCode = stampCode; }
}
