
import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { PageTitle } from "@/components/layout/PageTitle";
import { modules } from "@/config/brand";
import {
    getAttendanceRecords,
    getAttendanceEmployees
} from "@/modules/attendance/service";
import { getSession, hasFeature, hasRole } from "@/server/auth/session";
import { FeatureOff } from "@/components/layout/FeatureOff";
import { db } from "@/server/db";
import { AttendanceView } from "@/components/modules/attendance/AttendanceView";
import { getAttendanceDay } from "@/modules/attendance/day";
import { LiveAttendance } from "@/components/modules/attendance/LiveAttendance";

export const instant = false;
export const metadata: Metadata = { title: "Attendance" };

export default async function AttendancePage() {
    const session = await getSession();

    if (!session) {
        redirect("/login");
    }

    if (!hasFeature(session, "shifts")) {
        return <FeatureOff feature="shifts" canManage={hasRole(session, "ADMIN")} />;
    }

    const company = await db.company.findUnique({
        where: { id: session.companyId },
        select: { timezone: true },
    });

    if (!company) {
        redirect("/dashboard");
    }

    const timezone = company.timezone || "Asia/Karachi";

    const now = new Date();
    const todayKey = new Intl.DateTimeFormat("en-CA", {
        timeZone: timezone,
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
    }).format(now);

    const [year, month, day] = todayKey.split("-").map(Number);
    const weekday = new Date(Date.UTC(year, month - 1, day)).getUTCDay();
    const daysSinceMonday = (weekday + 6) % 7;

    const monday = new Date(
        Date.UTC(year, month - 1, day - daysSinceMonday),
    );

    const nextMonday = new Date(monday);
    nextMonday.setUTCDate(nextMonday.getUTCDate() + 7);

    const dateKey = (date: Date) =>
        [
            date.getUTCFullYear(),
            String(date.getUTCMonth() + 1).padStart(2, "0"),
            String(date.getUTCDate()).padStart(2, "0"),
        ].join("-");

    const zonedStart = (key: string) => {
        const [y, m, d] = key.split("-").map(Number);
        const target = Date.UTC(y, m - 1, d);
        let low = target - 36 * 60 * 60 * 1000;
        let high = target + 36 * 60 * 60 * 1000;

        const getKey = (value: number) =>
            new Intl.DateTimeFormat("en-CA", {
                timeZone: timezone,
                year: "numeric",
                month: "2-digit",
                day: "2-digit",
            }).format(new Date(value));

        while (getKey(low) >= key) low -= 86400000;
        while (getKey(high) < key) high += 86400000;

        while (high - low > 1) {
            const mid = Math.floor((low + high) / 2);
            if (getKey(mid) >= key) high = mid;
            else low = mid;
        }

        return new Date(high);
    };

    const from = zonedStart(dateKey(monday));
    const to = zonedStart(dateKey(nextMonday));

    const employees =
        session.role === "EMPLOYEE"
            ? []
            : await getAttendanceEmployees(
                session.companyId,
                session.userId,
                session.role,
            );

    const [data, dayData] = await Promise.all([
        getAttendanceRecords(
            session.companyId,
            session.userId,
            session.role,
            session.employeeId,
            {
                from,
                to,
                page: 1,
                limit: 25,
            },
        ),
        getAttendanceDay(
            session.companyId,
            session.userId,
            session.role,
            session.employeeId,
            {},
        ),
    ]);

    const initialQuery = new URLSearchParams({
        from: from.toISOString(),
        to: to.toISOString(),
        page: "1",
        limit: "25",
    }).toString();

    return (
        <>
            <LiveAttendance />
            <PageTitle
                eyebrow={modules.shifts.name}
                title="Attendance"
                subtitle="Review clock-ins, clock-outs, attendance activity and exceptions."
            />
            <AttendanceView
                data={data}
                initialQuery={initialQuery}
                day={dayData}
                canSeeTeam={session.role !== "EMPLOYEE"}
                timezone={timezone}
                employees={employees}
            />
        </>
    );
}
