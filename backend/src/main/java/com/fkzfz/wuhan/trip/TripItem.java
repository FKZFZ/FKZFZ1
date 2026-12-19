package com.fkzfz.wuhan.trip;

import com.baomidou.mybatisplus.annotation.IdType;
import com.baomidou.mybatisplus.annotation.TableId;
import com.baomidou.mybatisplus.annotation.TableName;

@TableName("trip_item")
public class TripItem {
    @TableId(type = IdType.AUTO)
    private Long id;
    private Long tripId;
    private Integer seq;
    private String arriveTime;
    private String title;
    private Integer stayMin;
    private Integer queueMin;
    private String tip;

    public Long getId() { return id; }
    public void setId(Long id) { this.id = id; }
    public Long getTripId() { return tripId; }
    public void setTripId(Long tripId) { this.tripId = tripId; }
    public Integer getSeq() { return seq; }
    public void setSeq(Integer seq) { this.seq = seq; }
    public String getArriveTime() { return arriveTime; }
    public void setArriveTime(String arriveTime) { this.arriveTime = arriveTime; }
    public String getTitle() { return title; }
    public void setTitle(String title) { this.title = title; }
    public Integer getStayMin() { return stayMin; }
    public void setStayMin(Integer stayMin) { this.stayMin = stayMin; }
    public Integer getQueueMin() { return queueMin; }
    public void setQueueMin(Integer queueMin) { this.queueMin = queueMin; }
    public String getTip() { return tip; }
    public void setTip(String tip) { this.tip = tip; }
}
