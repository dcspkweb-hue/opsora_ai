declare module "zkteco-js" {
  /** Minimal typings for zkteco-js 1.7.x (the package ships none). */
  export default class ZKLib {
    constructor(ip: string, port: number, timeout: number, inport: number);
    createSocket(cbErr?: (err: unknown) => void, cbClose?: (type: string) => void): Promise<boolean>;
    disconnect(): Promise<void>;
    getInfo(): Promise<{ userCounts?: number; logCounts?: number; logCapacity?: number }>;
    getAttendanceSize(): Promise<number>;
    getAttendances(cb?: (...args: unknown[]) => void): Promise<{ data?: unknown[] } | unknown[]>;
    getRealTimeLogs(cb: (log: unknown) => void): Promise<void>;
    getSerialNumber(): Promise<string>;
    getDeviceName(): Promise<string>;
    getTime(): Promise<Date>;
    setTime(t: Date): Promise<boolean>;
  }
}
