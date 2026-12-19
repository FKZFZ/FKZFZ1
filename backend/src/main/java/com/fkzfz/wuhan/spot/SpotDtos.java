package com.fkzfz.wuhan.spot;

import java.math.BigDecimal;
import java.time.LocalDateTime;

public final class SpotDtos {
    private SpotDtos() {
    }

    public record SnapshotView(
            LocalDateTime tickTime,
            String weather,
            BigDecimal tempC,
            Integer occupancy,
            Integer capacity,
            String crowdLevel,
            String riskLevel,
            String riskNote,
            Integer forecastPeak) {
        public static SnapshotView of(SpotSnapshot s) {
            if (s == null) {
                return null;
            }
            return new SnapshotView(s.getTickTime(), s.getWeather(), s.getTempC(), s.getOccupancy(),
                    s.getCapacity(), s.getCrowdLevel(), s.getRiskLevel(), s.getRiskNote(), s.getForecastPeak());
        }
    }

    public record SpotView(
            String spotId,
            String name,
            String seal,
            String en,
            String district,
            String theme,
            String themeName,
            String adcode,
            BigDecimal lat,
            BigDecimal lng,
            String tagline,
            String ticket,
            String openText,
            String area,
            String intro,
            Object highlights,
            SnapshotView snapshot) {
    }
}
