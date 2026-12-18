
export type AttendanceRecord = {
    id: string;
    employeeId: string;
    employeeName: string;
    branch: string;
    branchId: string | null;
    clockIn: Date;
    clockOut: Date | null;
    minutesLate: number;
    source: string;
    shift: {
        id: string;
        startsAt: Date;
        endsAt: Date;
        status: string;
    } | null;
    exceptionCount: number;
};

export type AttendanceRecordsData = {
    records: AttendanceRecord[];
    pagination: {
        page: number;
        limit: number;
        total: number;
        totalPages: number;
    };
};
