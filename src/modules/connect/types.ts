export type ConnectRole = "OWNER" | "ADMIN" | "MANAGER" | "EMPLOYEE";

export type ConnectPost = {
    id: string;
    title: string;
    body: string;
    locationId: string | null;
    mustAck: boolean;
    pinned: boolean;
    createdAt: Date;
    author: {
        firstName: string;
        lastName: string;
        jobTitle: string | null;
    } | null;
    reads: {
        readAt: Date;
        acknowledgedAt: Date | null;
    }[];
    comments: {
        id: string;
        body: string;
        createdAt: Date;
        employee: {
            firstName: string;
            lastName: string;
            jobTitle: string | null;
        };
    }[];
    _count?: {
        reads: number;
        comments: number;
    };
};

export type ConnectLocation = {
    id: string;
    name: string;
};