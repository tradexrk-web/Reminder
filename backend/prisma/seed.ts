import { PrismaClient, RoleName } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main() {
  console.log("Seeding Reminder CRM database...");

  // 1. Seed Roles
  const roleDefinitions: { name: RoleName; description: string }[] = [
    {
      name: RoleName.ADMIN,
      description:
        "Full application access, user management, SMTP settings, and reports",
    },
    {
      name: RoleName.MANAGER,
      description:
        "View team reminders, create and assign reminders, view team reports",
    },
    {
      name: RoleName.USER,
      description:
        "Create personal reminders, manage assigned reminders, use shared templates",
    },
  ];

  const roleMap: Record<RoleName, string> = {} as Record<RoleName, string>;

  for (const r of roleDefinitions) {
    const role = await prisma.role.upsert({
      where: { name: r.name },
      update: { description: r.description },
      create: { name: r.name, description: r.description },
    });
    roleMap[r.name] = role.id;
  }

  // 2. Seed Default Categories
  const defaultCategories = [
    { name: "General", color: "#64748B", description: "General business reminders" },
    { name: "Follow-Up", color: "#3B82F6", description: "Client and prospect follow-ups" },
    { name: "Client Communication", color: "#10B981", description: "Ongoing client updates and check-ins" },
    { name: "Meetings", color: "#8B5CF6", description: "Meeting reminders and agendas" },
    { name: "Administrative", color: "#F59E0B", description: "Internal operations and admin tasks" },
    { name: "Finance", color: "#EF4444", description: "Invoices, renewals, and billing reminders" },
    { name: "Marketing", color: "#EC4899", description: "Outreach and coordination tasks" },
    { name: "Personal", color: "#06B6D4", description: "Personal reminders" },
  ];

  const categoryMap: Record<string, string> = {};
  for (const cat of defaultCategories) {
    const created = await prisma.category.upsert({
      where: { name: cat.name },
      update: { color: cat.color, description: cat.description, isDefault: true },
      create: {
        name: cat.name,
        color: cat.color,
        description: cat.description,
        isDefault: true,
      },
    });
    categoryMap[cat.name] = created.id;
  }

  // 3. Seed Default Users
  const adminPasswordHash = await bcrypt.hash("Admin@123456", 12);
  const managerPasswordHash = await bcrypt.hash("Manager@123456", 12);
  const userPasswordHash = await bcrypt.hash("User@123456", 12);

  const adminUser = await prisma.user.upsert({
    where: { email: "admin@remindercrm.local" },
    update: {},
    create: {
      name: "System Administrator",
      email: "admin@remindercrm.local",
      passwordHash: adminPasswordHash,
      roleId: roleMap[RoleName.ADMIN],
      timezone: "America/New_York",
    },
  });

  await prisma.user.upsert({
    where: { email: "manager@remindercrm.local" },
    update: {},
    create: {
      name: "Team Manager",
      email: "manager@remindercrm.local",
      passwordHash: managerPasswordHash,
      roleId: roleMap[RoleName.MANAGER],
      timezone: "America/New_York",
    },
  });

  await prisma.user.upsert({
    where: { email: "user@remindercrm.local" },
    update: {},
    create: {
      name: "Alex Rivera",
      email: "user@remindercrm.local",
      passwordHash: userPasswordHash,
      roleId: roleMap[RoleName.USER],
      timezone: "America/New_York",
    },
  });

  // 4. Seed Starter Email Templates
  const existingTemplates = await prisma.emailTemplate.count();
  if (existingTemplates === 0) {
    await prisma.emailTemplate.createMany({
      data: [
        {
          name: "Payment Follow-Up",
          description: "Polite reminder for an upcoming or overdue invoice payment",
          subject: "Friendly Reminder: Upcoming Invoice Payment",
          body: "<p>Hi {{recipient_name}},</p><p>I hope you are doing well. This is a quick reminder regarding your upcoming invoice scheduled for <strong>{{reminder_date}}</strong>.</p><p>Please let us know if you have any questions or need a copy of the statement.</p><p>Best regards,<br/>{{sender_name}}<br/>{{company_name}}</p>",
          categoryId: categoryMap["Finance"],
          createdById: adminUser.id,
        },
        {
          name: "Meeting Confirmation",
          description: "Confirm an upcoming scheduled meeting with agenda notes",
          subject: "Meeting Confirmation for {{reminder_date}}",
          body: "<p>Hello {{recipient_name}},</p><p>We are looking forward to our upcoming meeting on <strong>{{reminder_date}}</strong>.</p><ul><li>Review current project milestones</li><li>Confirm next steps and action items</li><li>Address any open questions</li></ul><p>Please reply if you need to reschedule.</p><p>Best,<br/>{{sender_name}}</p>",
          categoryId: categoryMap["Meetings"],
          createdById: adminUser.id,
        },
        {
          name: "Client Check-In",
          description: "Routine client communication check-in",
          subject: "Checking In — {{company_name}}",
          body: "<p>Hi {{recipient_name}},</p><p>I wanted to check in and see how everything is going on your end. If there is anything our team at {{company_name}} can assist you with, please feel free to reach out.</p><p>Warm regards,<br/>{{sender_name}}</p>",
          categoryId: categoryMap["Client Communication"],
          createdById: adminUser.id,
        },
      ],
    });
  }

  console.log("Seed completed successfully.");
}

main()
  .catch((e) => {
    console.error("Seed error:", e);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
