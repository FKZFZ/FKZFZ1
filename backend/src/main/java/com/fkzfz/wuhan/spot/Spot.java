package com.fkzfz.wuhan.spot;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@TableName("spot")
public class Spot {
    @TableId(type = IdType.INPUT)
    private String spotId;
    private String name;
    private String seal;
    private String en;
    private String district;
    private String theme;
    private String themeName;
    private String adcode;
    private BigDecimal lat;
    private BigDecimal lng;
    private String tagline;
    private String ticket;
    private String openText;
    private String area;
    private String intro;
    private String highlightsJson;
    private Integer sortOrder;
    private LocalDateTime createdAt;
    private LocalDateTime updatedAt;

    public String getSpotId() { return spotId; }
    public void setSpotId(String spotId) { this.spotId = spotId; }
    public String getName() { return name; }
    public void setName(String name) { this.name = name; }
    public String getSeal() { return seal; }
    public void setSeal(String seal) { this.seal = seal; }
    public String getEn() { return en; }
    public void setEn(String en) { this.en = en; }
    public String getDistrict() { return district; }
    public void setDistrict(String district) { this.district = district; }
    public String getTheme() { return theme; }
    public void setTheme(String theme) { this.theme = theme; }
    public String getThemeName() { return themeName; }
    public void setThemeName(String themeName) { this.themeName = themeName; }
    public String getAdcode() { return adcode; }
    public void setAdcode(String adcode) { this.adcode = adcode; }
    public BigDecimal getLat() { return lat; }
    public void setLat(BigDecimal lat) { this.lat = lat; }
    public BigDecimal getLng() { return lng; }
    public void setLng(BigDecimal lng) { this.lng = lng; }
    public String getTagline() { return tagline; }
    public void setTagline(String tagline) { this.tagline = tagline; }
    public String getTicket() { return ticket; }
    public void setTicket(String ticket) { this.ticket = ticket; }
    public String getOpenText() { return openText; }
    public void setOpenText(String openText) { this.openText = openText; }
    public String getArea() { return area; }
    public void setArea(String area) { this.area = area; }
    public String getIntro() { return intro; }
    public void setIntro(String intro) { this.intro = intro; }
    public String getHighlightsJson() { return highlightsJson; }
    public void setHighlightsJson(String highlightsJson) { this.highlightsJson = highlightsJson; }
    public Integer getSortOrder() { return sortOrder; }
    public void setSortOrder(Integer sortOrder) { this.sortOrder = sortOrder; }
    public LocalDateTime getCreatedAt() { return createdAt; }
    public void setCreatedAt(LocalDateTime createdAt) { this.createdAt = createdAt; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
