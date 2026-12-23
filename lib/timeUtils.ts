/**
 * Get relative time string (e.g., "2m ago", "1h ago")
 */
export function getRelativeTime(timestamp: number): string {
    const now = Date.now();
    const diff = now - timestamp;

    const seconds = Math.floor(diff / 1000);
    const minutes = Math.floor(seconds / 60);
    const hours = Math.floor(minutes / 60);
    const days = Math.floor(hours / 24);

    if (seconds < 60) {
        return "Just now";
    } else if (minutes < 60) {
        return `${minutes}m ago`;
    } else if (hours < 24) {
        return `${hours}h ago`;
    } else if (days < 7) {
        return `${days}d ago`;
    } else {
        const date = new Date(timestamp);
        const monthNames = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
        return `${monthNames[date.getMonth()]} ${date.getDate()}`;
    }
}

export function formatScheduledTimeForEmail(timestamp: number, timezone: string): string {
    const date = new Date(timestamp);
    // h23 rather than hour12: false, which prints midnight as "24:00".
    const formatter = new Intl.DateTimeFormat("en-US", {
        timeZone: timezone,
        month: "short",
        day: "numeric",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    });
    const parts = formatter.formatToParts(date);
    const getPart = (type: Intl.DateTimeFormatPartTypes) =>
        parts.find((part) => part.type === type)?.value;

    return `${getPart("month")} ${getPart("day")}, ${getPart("year")} at ${getPart("hour")}:${getPart("minute")}`;
}

type TimeZoneDateParts = {
    year: number;
    month: number;
    day: number;
    hour: number;
    minute: number;
};

export function getTimeZoneDateParts(
    timestamp: number,
    timezone: string
): TimeZoneDateParts {
    const formatter = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
        hour: "2-digit",
        minute: "2-digit",
        hourCycle: "h23",
    });
    const parts = formatter.formatToParts(new Date(timestamp));
    const getNumber = (type: Intl.DateTimeFormatPartTypes) => {
        const value = parts.find((part) => part.type === type)?.value;
        if (!value) {
            throw new Error(`Missing ${type} while formatting date parts`);
        }
        return Number(value);
    };

    return {
        year: getNumber("year"),
        month: getNumber("month"),
        day: getNumber("day"),
        hour: getNumber("hour"),
        minute: getNumber("minute"),
    };
}

export function getTimeZoneDateKey(timestamp: number, timezone: string): string {
    const { year, month, day } = getTimeZoneDateParts(timestamp, timezone);
    return `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
}
