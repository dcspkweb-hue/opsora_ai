/**
 * Demo data for Opsora AI: a restaurant chain with 4 Lahore branches.
 * Run: npm run db:seed   (this WIPES existing data in the database)
 */
import "dotenv/config";
import { PrismaPg } from "@prisma/adapter-pg";
import { PrismaClient } from "../src/generated/prisma/client";
import type { Role } from "../src/generated/prisma/enums";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient({ adapter: new PrismaPg({ connectionString: process.env.DATABASE_URL }) });
const DEMO_PASSWORD = "Opsora@123";

const day = (offset: number, h = 0, m = 0) => {
  const d = new Date();
  d.setHours(0, 0, 0, 0);
  d.setDate(d.getDate() + offset);
  d.setHours(h, m, 0, 0);
  return d;
};
// Small deterministic random so the demo looks the same every time.
let seed = 42;
const rnd = () => ((seed = (seed * 9301 + 49297) % 233280) / 233280);
const pick = <T,>(xs: T[]) => xs[Math.floor(rnd() * xs.length)];

async function main() {
  console.log("Clearing old data…");
  await prisma.company.deleteMany();

  const company = await prisma.company.create({ data: { name: "Al-Noor Foods (Demo)", industry: "Restaurants" } });
  const companyId = company.id;

  const locs = await Promise.all(
    [
      { name: "Gulberg", city: "Lahore", latitude: 31.5204, longitude: 74.3587 },
      { name: "DHA Phase 6", city: "Lahore", latitude: 31.4697, longitude: 74.4563 },
      { name: "Johar Town", city: "Lahore", latitude: 31.4697, longitude: 74.2728 },
      { name: "Bahria Town", city: "Lahore", latitude: 31.3656, longitude: 74.1856 },
    ].map((l) => prisma.location.create({ data: { ...l, companyId, radiusM: 200 } })),
  );
  const deps = await Promise.all(["Kitchen", "Front of House", "Delivery", "Management"].map((name) => prisma.department.create({ data: { name, companyId } })));
  const dep = (n: string) => deps.find((d) => d.name === n)!.id;

  const hash = await bcrypt.hash(DEMO_PASSWORD, 10);
  const mkUser = (email: string, role: Role) =>
    prisma.user.create({
      data: {
        companyId,
        email,
        passwordHash: hash,
        role,
        memberships: {
          create: { companyId, role, isActive: true },
        },
      },
    });

  // People with logins
  const owner = await prisma.employee.create({
    data: { companyId, firstName: "Ahmed", lastName: "Raza", jobTitle: "Owner / CEO", email: "owner@demo.pk", departmentId: dep("Management"), locationId: locs[0].id, monthlySalary: 450000, userId: (await mkUser("owner@demo.pk", "OWNER")).id },
  });
  const manager = await prisma.employee.create({
    data: { companyId, firstName: "Sana", lastName: "Malik", jobTitle: "Operations Manager", email: "manager@demo.pk", departmentId: dep("Management"), locationId: locs[0].id, managerId: owner.id, monthlySalary: 180000, userId: (await mkUser("manager@demo.pk", "MANAGER")).id },
  });
  const empUser = await prisma.employee.create({
    data: { companyId, firstName: "Usman", lastName: "Tariq", jobTitle: "Cashier", email: "employee@demo.pk", departmentId: dep("Front of House"), locationId: locs[0].id, managerId: manager.id, monthlySalary: 45000, userId: (await mkUser("employee@demo.pk", "EMPLOYEE")).id },
  });

  // Staff without logins
  const first = ["Ali", "Hamza", "Ayesha", "Fatima", "Bilal", "Zain", "Hira", "Omar", "Maryam", "Saad", "Iqra", "Faisal", "Noor", "Kashif", "Rabia", "Imran", "Mehwish", "Junaid", "Areeba", "Talha", "Sobia"];
  const last = ["Khan", "Ahmed", "Butt", "Chaudhry", "Sheikh", "Qureshi", "Mirza", "Hussain", "Javed", "Iqbal", "Aslam"];
  const roles = [
    { t: "Chef", d: "Kitchen", pay: 70000 },
    { t: "Line Cook", d: "Kitchen", pay: 48000 },
    { t: "Waiter", d: "Front of House", pay: 42000 },
    { t: "Cashier", d: "Front of House", pay: 45000 },
    { t: "Rider", d: "Delivery", pay: 40000 },
    { t: "Branch Supervisor", d: "Management", pay: 95000 },
  ];
  const staff = [empUser];
  for (let i = 0; i < first.length; i++) {
    const r = i < 4 ? roles[5] : pick(roles.slice(0, 5));
    staff.push(
      await prisma.employee.create({
        data: {
          companyId,
          firstName: first[i],
          lastName: pick(last),
          jobTitle: r.t,
          phone: `03${Math.floor(rnd() * 9e8 + 1e8)}`,
          departmentId: dep(r.d),
          locationId: locs[i % 4].id,
          managerId: manager.id,
          monthlySalary: r.pay,
          hireDate: day(-Math.floor(rnd() * 900) - 30),
        },
      }),
    );
  }

  // Shifts: last 7 days + next 7 days. Two shifts a day (10:00-18:00, 16:00-00:00).
  console.log("Creating shifts and attendance…");
  const now = new Date();
  for (let offset = -6; offset <= 7; offset++) {
    for (const [i, e] of staff.entries()) {
      if ((i + offset) % 6 === 0) continue; // day off
      const evening = (Math.floor(i / 4) + offset) % 2 === 0; // mix of day/evening shifts in every branch
      const startsAt = day(offset, evening ? 16 : 10);
      const endsAt = day(offset, evening ? 24 : 18);
      const shift = await prisma.shift.create({ data: { companyId, employeeId: e.id, locationId: e.locationId!, role: e.jobTitle, startsAt, endsAt } });
      // Attendance for shifts that already started (some no-shows, some late).
      if (startsAt <= now) {
        const r = rnd();
        if (r < 0.08) continue; // no-show
        const late = r < 0.25 ? Math.floor(rnd() * 35) + 6 : Math.floor(rnd() * 4);
        const clockIn = new Date(startsAt.getTime() + late * 60000);
        if (clockIn > now) continue;
        const clockOut = endsAt <= now ? new Date(endsAt.getTime() + Math.floor(rnd() * 20) * 60000) : null;
        const loc = locs.find((l) => l.id === e.locationId)!;
        await prisma.attendance.create({ data: { companyId, employeeId: e.id, shiftId: shift.id, clockIn, clockOut, minutesLate: late, inLat: loc.latitude, inLng: loc.longitude, source: pick(["mobile", "biometric", "web"]) } });
      }
    }
  }
  // Open (unassigned) shifts that the AI will flag.
  for (const [o, li, role] of [[1, 3, "Waiter"], [2, 3, "Rider"], [3, 1, "Line Cook"], [5, 2, "Cashier"]] as const) {
    await prisma.shift.create({ data: { companyId, locationId: locs[li].id, role, startsAt: day(o, 16), endsAt: day(o, 24), notes: "Open shift – needs cover" } });
  }

  console.log("Creating leave, training, news and reviews…");
  await prisma.leaveRequest.createMany({
    data: [
      { companyId, employeeId: staff[3].id, type: "Annual", startDate: day(3), endDate: day(5), reason: "Family wedding in Faisalabad", createdAt: day(-3) },
      { companyId, employeeId: staff[7].id, type: "Sick", startDate: day(0), endDate: day(1), reason: "Fever" },
      { companyId, employeeId: empUser.id, type: "Casual", startDate: day(9), endDate: day(9), reason: "Personal work" },
      { companyId, employeeId: staff[10].id, type: "Annual", startDate: day(-10), endDate: day(-8), status: "APPROVED" },
    ],
  });

  const hygiene = await prisma.course.create({
    data: {
      companyId,
      title: "Food Safety & Hygiene Basics",
      category: "Compliance",
      description: "Mandatory for all kitchen and front-of-house staff.",
      passScore: 70,
      lessons: {
        create: [
          { order: 1, title: "Personal hygiene", content: "Wash hands for 20 seconds before handling food, after using the washroom and after touching raw meat. Keep nails short and wear a clean uniform and hair net every shift." },
          { order: 2, title: "Safe temperatures", content: "Keep cold food at 5°C or below and hot food at 63°C or above. Food left between these temperatures for more than 2 hours must be thrown away." },
          { order: 3, title: "Cross-contamination", content: "Use red boards for raw meat, green for vegetables and blue for fish. Store raw meat on the bottom shelf of the fridge." },
        ],
      },
      questions: {
        create: [
          { question: "How long should you wash your hands?", options: ["5 seconds", "20 seconds", "1 minute"], correctIndex: 1 },
          { question: "Cold food must be stored at or below…", options: ["5°C", "15°C", "25°C"], correctIndex: 0 },
          { question: "Where should raw meat be kept in the fridge?", options: ["Top shelf", "Middle shelf", "Bottom shelf"], correctIndex: 2 },
        ],
      },
    },
  });
  const service = await prisma.course.create({
    data: {
      companyId,
      title: "Customer Service Excellence",
      category: "Skills",
      description: "Greeting, handling complaints and upselling.",
      lessons: {
        create: [
          { order: 1, title: "The first 30 seconds", content: "Greet every guest within 30 seconds, make eye contact and smile. Use the guest's name when you know it." },
          { order: 2, title: "Handling complaints", content: "Listen fully, apologise, fix the issue quickly and inform your supervisor. Never argue with a guest." },
        ],
      },
      questions: {
        create: [
          { question: "Greet a guest within…", options: ["30 seconds", "2 minutes", "5 minutes"], correctIndex: 0 },
          { question: "When a guest complains you should first…", options: ["Explain the policy", "Listen fully", "Call security"], correctIndex: 1 },
        ],
      },
    },
  });
  const fire = await prisma.course.create({
    data: {
      companyId,
      title: "Fire Safety & Emergency Exits",
      category: "Compliance",
      description: "Annual refresher for every employee.",
      lessons: { create: [{ order: 1, title: "Using an extinguisher", content: "Remember PASS: Pull the pin, Aim at the base, Squeeze the handle, Sweep side to side." }] },
      questions: { create: [{ question: "What does the 'A' in PASS stand for?", options: ["Alarm", "Aim at the base", "Alert others"], correctIndex: 1 }] },
    },
  });
  for (const [i, e] of staff.entries()) {
    const r = rnd();
    await prisma.enrollment.create({
      data: { companyId, courseId: hygiene.id, employeeId: e.id, dueDate: day(i % 3 === 0 ? -2 : 10), ...(r < 0.6 ? { status: "COMPLETED", progress: 100, score: 80 + Math.floor(rnd() * 20), completedAt: day(-Math.floor(rnd() * 20)) } : r < 0.8 ? { status: "IN_PROGRESS", progress: 50 } : {}) },
    });
    if (i % 2 === 0) await prisma.enrollment.create({ data: { companyId, courseId: service.id, employeeId: e.id, dueDate: day(14), ...(rnd() < 0.4 ? { status: "COMPLETED", progress: 100, score: 100, completedAt: day(-2) } : {}) } });
  }
  await prisma.enrollment.create({ data: { companyId, courseId: fire.id, employeeId: empUser.id, dueDate: day(7) } });

  const p1 = await prisma.post.create({
    data: { companyId, authorId: owner.id, title: "New hygiene SOP from Monday", body: "From Monday every kitchen team member must complete the Food Safety course and wear hair nets on every shift. Please acknowledge this post.", mustAck: true, pinned: true, createdAt: day(-2, 9) },
  });
  const p2 = await prisma.post.create({
    data: { companyId, authorId: manager.id, title: "Ramadan timings", body: "During Ramadan, evening shifts will start 30 minutes before iftar. Updated rosters are in the Schedule.", createdAt: day(-1, 11) },
  });
  await prisma.post.create({ data: { companyId, authorId: manager.id, title: "Bahria Town: AC maintenance on Thursday", body: "Technicians will be on site from 9 to 11 AM. The dining hall opens at 11:30.", locationId: locs[3].id, createdAt: day(0, 8) } });
  for (const e of staff.slice(0, 14)) await prisma.postRead.create({ data: { postId: p1.id, employeeId: e.id } });
  for (const e of staff.slice(0, 18)) await prisma.postRead.create({ data: { postId: p2.id, employeeId: e.id } });
  await prisma.comment.create({ data: { postId: p1.id, employeeId: staff[2].id, body: "Noted. Hair nets have been restocked at Johar Town." } });

  const strengths = ["Always on time and helpful to new staff", "Excellent with customers", "Keeps the kitchen spotless", "Fast and accurate on the till", "Great team player during rush hours"];
  const improve = ["Communicate earlier when running late", "Follow the plating guide more closely", "Upsell desserts more often", "Complete pending training on time", ""];
  for (const e of staff) {
    await prisma.review.create({ data: { companyId, reviewerId: manager.id, revieweeId: e.id, type: "MANAGER", rating: 3 + Math.floor(rnd() * 3), strengths: pick(strengths), improvements: pick(improve) || null, period: "2026-Q4" } });
    if (rnd() < 0.5) await prisma.review.create({ data: { companyId, reviewerId: pick(staff).id, revieweeId: e.id, type: "PEER", rating: 3 + Math.floor(rnd() * 3), strengths: pick(strengths), period: "2026-Q4" } });
  }
  await prisma.review.create({ data: { companyId, reviewerId: manager.id, revieweeId: empUser.id, type: "RECOGNITION", rating: 5, strengths: "Well done for handling the Friday rush alone!" } });
  await prisma.goal.createMany({
    data: [
      { companyId, employeeId: empUser.id, title: "Zero till discrepancies this month", progress: 60, dueDate: day(25) },
      { companyId, employeeId: empUser.id, title: "Complete Customer Service course", progress: 30, dueDate: day(14) },
      { companyId, employeeId: manager.id, title: "Bring late arrivals below 5%", progress: 40, dueDate: day(30) },
    ],
  });

  console.log(`\nDemo ready. Sign in with password "${DEMO_PASSWORD}":`);
  console.log("  owner@demo.pk     (Owner)");
  console.log("  manager@demo.pk   (Manager)");
  console.log("  employee@demo.pk  (Employee)");
}

main()
  .catch((e) => {
    console.error(e);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
