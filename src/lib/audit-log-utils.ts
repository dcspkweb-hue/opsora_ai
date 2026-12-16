
const ACTION_LABELS: Record<string, string> = {
    "academy.course.create": "Course Created",
    "academy.course.update": "Course Updated",
    "academy.lesson.create": "Lesson Created",
    "academy.lesson.update": "Lesson Updated",
    "academy.material.create": "Course Material Added",
    "academy.material.delete": "Course Material Deleted",
    "academy.quiz.submit": "Quiz Submitted",
    "academy.quiz_question.create": "Quiz Question Created",
    "academy.quiz_question.update": "Quiz Question Updated",
    "academy.quiz_question.delete": "Quiz Question Deleted",

    "attendance.device.create": "Attendance Device Registered",
    "attendance.device.update": "Attendance Device Updated",
    "attendance.device.delete": "Attendance Device Removed",
    "attendance.device.rotate_key": "Attendance Device Key Rotated",
    "attendance.device_user.link": "Device PIN Linked",
    "attendance.device_user.unlink": "Device PIN Unlinked",

    "connect.post.create": "Announcement Created",

    "employee.account.link": "Employee Account Linked",

    "manager.branch_scopes.replace": "Manager Branch Permissions Updated",

    "organization.invitation.create": "Invitation Created",
    "organization.invitation.accept": "Invitation Accepted",
    "organization.invitation.resend": "Invitation Resent",
    "organization.invitation.revoke": "Invitation Revoked",

    "pulse.goal.create": "Goal Created",
    "pulse.goal.update": "Goal Updated",
    "pulse.review.create": "Review Submitted",
    "pulse.review_cycle.create": "Review Cycle Created",
    "pulse.review_cycle.close": "Review Cycle Closed",
    "pulse.review_cycle.archive": "Review Cycle Archived",

    "user.role.change": "User Role Changed",
};

const FIELD_LABELS: Record<string, string> = {
    id: "ID",
    userId: "User",
    employeeId: "Employee",
    revieweeId: "Reviewee",
    reviewCycleId: "Review Cycle",
    cycleId: "Review Cycle",
    courseId: "Course",
    lessonId: "Lesson",
    locationId: "Location",
    locationIds: "Locations",
    cloudinaryPublicId: "Cloudinary Asset ID",
    correctIndex: "Correct Answer Index",
    durationMinutes: "Duration",
    passScore: "Passing Score",
    startsAt: "Start Date",
    endsAt: "End Date",
    closedAt: "Closed At",
    archivedAt: "Archived At",
    revokedAt: "Revoked At",
    expiresAt: "Expiration Date",
    dueDate: "Due Date",
    createdAt: "Created At",
    updatedAt: "Updated At",
    isArchived: "Archived",
    mustAck: "Acknowledgement Required",
    pin: "Device PIN",
    deviceId: "Device",
    keyRotatedAt: "Key Rotated At",
};

const ENTITY_LABELS: Record<string, string> = {
    ReviewCycle: "Review Cycle",
    QuizQuestion: "Quiz Question",
    CourseMaterial: "Course Material",
    CourseEnrollment: "Course Enrollment",
    OrganizationMember: "Organization Member",
    AttendanceDevice: "Attendance Device",
    DeviceUserMap: "Device PIN Link",
};

function titleCase(value: string): string {
    return value
        .replace(/([a-z0-9])([A-Z])/g, "$1 $2")
        .replace(/[._-]+/g, " ")
        .replace(/\s+/g, " ")
        .trim()
        .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function formatAuditAction(action: string): string {
    if (ACTION_LABELS[action]) {
        return ACTION_LABELS[action];
    }

    const parts = action.split(".");
    const operation = parts.pop() ?? "";
    const subject = parts.map(titleCase).join(" ");

    const operationLabels: Record<string, string> = {
        create: "Created",
        update: "Updated",
        delete: "Deleted",
        archive: "Archived",
        close: "Closed",
        submit: "Submitted",
        accept: "Accepted",
        revoke: "Revoked",
        resend: "Resent",
        link: "Linked",
        replace: "Updated",
        change: "Changed",
    };

    const readableOperation =
        operationLabels[operation] ?? titleCase(operation);

    return subject
        ? `${subject} ${readableOperation}`
        : readableOperation;
}

export function formatAuditEntity(entity: string): string {
    return ENTITY_LABELS[entity] ?? titleCase(entity);
}

export function formatAuditField(field: string): string {
    if (FIELD_LABELS[field]) {
        return FIELD_LABELS[field];
    }

    return titleCase(field);
}

export function formatAuditValue(
    value: unknown,
    field?: string,
): string {
    if (value === null || value === undefined) {
        return "Not set";
    }

    if (typeof value === "boolean") {
        return value ? "Yes" : "No";
    }

    if (typeof value === "number") {
        return field === "progress" ? `${value}%` : String(value);
    }

    if (typeof value === "string") {
        if (
            field &&
            /(At|Date|Until|From|dueDate|expiresAt)$/i.test(field) &&
            !Number.isNaN(Date.parse(value))
        ) {
            return new Date(value).toLocaleString();
        }

        return value;
    }

    if (Array.isArray(value)) {
        return value
            .map((item) => formatAuditValue(item))
            .join(", ");
    }

    if (typeof value === "object") {
        return Object.entries(value as Record<string, unknown>)
            .map(
                ([key, nestedValue]) =>
                    `${formatAuditField(key)}: ${formatAuditValue(nestedValue, key)}`,
            )
            .join(" · ");
    }

    return String(value);
}
