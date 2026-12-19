package com.fkzfz.wuhan.spot;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

import java.math.BigDecimal;
import java.time.LocalDateTime;

@TableName("spot_snapshot")
public class SpotSnapshot {
    @TableId(type = IdType.AUTO)
    private Long id;
    private String spotId;
    private LocalDateTime tickTime;
    private String weather;
    private BigDecimal tempC;
    private Integer occupancy;
    private Integer capacity;
    private String crowdLevel;
    private String riskLevel;
    private String riskNote;
    private Integer forecastPeak;
    private LocalDateTime updatedAt;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public String getSpotId() { return spotId; }
    public void setSpotId(String spotId) { this.spotId = spotId; }
    public LocalDateTime getTickTime() { return tickTime; }
    public void setTickTime(LocalDateTime tickTime) { this.tickTime = tickTime; }
    public String getWeather() { return weather; }
    public void setWeather(String weather) { this.weather = weather; }
    public BigDecimal getTempC() { return tempC; }
    public void setTempC(BigDecimal tempC) { this.tempC = tempC; }
    public Integer getOccupancy() { return occupancy; }
    public void setOccupancy(Integer occupancy) { this.occupancy = occupancy; }
    public Integer getCapacity() { return capacity; }
    public void setCapacity(Integer capacity) { this.capacity = capacity; }
    public String getCrowdLevel() { return crowdLevel; }
    public void setCrowdLevel(String crowdLevel) { this.crowdLevel = crowdLevel; }
    public String getRiskLevel() { return riskLevel; }
    public void setRiskLevel(String riskLevel) { this.riskLevel = riskLevel; }
    public String getRiskNote() { return riskNote; }
    public void setRiskNote(String riskNote) { this.riskNote = riskNote; }
    public Integer getForecastPeak() { return forecastPeak; }
    public void setForecastPeak(Integer forecastPeak) { this.forecastPeak = forecastPeak; }
    public LocalDateTime getUpdatedAt() { return updatedAt; }
    public void setUpdatedAt(LocalDateTime updatedAt) { this.updatedAt = updatedAt; }
}
