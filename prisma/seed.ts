import { PrismaClient, Role, ExamType, ExamStatus, QuestionType, Difficulty, ProctorLevel } from '@prisma/client'
import bcrypt from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding database...')

  // ── Platform org (for super admin) ────────────────────────────────────────
  const platformOrg = await prisma.organization.upsert({
    where: { slug: 'examcore-platform' },
    update: {},
    create: {
      name: 'ExamCore Platform',
      slug: 'examcore-platform',
      plan: 'enterprise',
      maxStudents: 999999,
      isActive: true,
      settings: { allowSelfRegistration: false },
    },
  })

  // ── University of Lagos org ────────────────────────────────────────────────
  const org = await prisma.organization.upsert({
    where: { slug: 'unilag' },
    update: {},
    create: {
      name: 'University of Lagos',
      slug: 'unilag',
      plan: 'professional',
      maxStudents: 5000,
      isActive: true,
      settings: { logoUrl: null, primaryColor: '#1d4ed8', allowSelfRegistration: true },
    },
  })
  console.log('✅ Organizations created')

  // ── Grading scheme ────────────────────────────────────────────────────────
  const gradingScheme = await prisma.gradingScheme.upsert({
    where: { id: 'seed-grading-unilag' },
    update: {},
    create: {
      id: 'seed-grading-unilag',
      organizationId: org.id,
      name: 'UNILAG Standard',
      bands: [
        { label: 'A', min: 70, max: 100 },
        { label: 'B', min: 60, max: 69 },
        { label: 'C', min: 50, max: 59 },
        { label: 'D', min: 45, max: 49 },
        { label: 'F', min: 0,  max: 44 },
      ],
    },
  })

  // ── Users ─────────────────────────────────────────────────────────────────
  const passwordHash = await bcrypt.hash('Password123!', 12)
  const superHash    = await bcrypt.hash('SuperAdmin123!', 12)

  // Super admin
  await prisma.user.upsert({
    where: { email: 'superadmin@examcore.ng' },
    update: {},
    create: {
      fullName:        'Platform Administrator',
      email:           'superadmin@examcore.ng',
      passwordHash:    superHash,
      role:            Role.super_admin,
      organizationId:  platformOrg.id,
      emailVerifiedAt: new Date(),
    },
  })

  const admin = await prisma.user.upsert({
    where: { email: 'admin@unilag.edu.ng' },
    update: {},
    create: {
      fullName: 'Dr. Adeyemi Olanrewaju', email: 'admin@unilag.edu.ng',
      passwordHash, role: Role.admin, organizationId: org.id, emailVerifiedAt: new Date(),
    },
  })

  await prisma.user.upsert({
    where: { email: 'examiner@unilag.edu.ng' },
    update: {},
    create: {
      fullName: 'Prof. Chukwu Emmanuel', email: 'examiner@unilag.edu.ng',
      passwordHash, role: Role.examiner, organizationId: org.id, emailVerifiedAt: new Date(),
    },
  })

  const studentData = [
    { name: 'Adaeze Okonkwo',   email: 'adaeze@student.unilag.edu.ng',  sid: 'CSC/2021/001' },
    { name: 'Chukwuemeka Eze',  email: 'emeka@student.unilag.edu.ng',   sid: 'CSC/2021/002' },
    { name: 'Fatima Al-Hassan', email: 'fatima@student.unilag.edu.ng',  sid: 'CSC/2021/003' },
    { name: 'Tunde Bakare',     email: 'tunde@student.unilag.edu.ng',   sid: 'CSC/2021/004' },
    { name: 'Ngozi Obi',        email: 'ngozi@student.unilag.edu.ng',   sid: 'CSC/2021/005' },
  ]

  const students = await Promise.all(
    studentData.map((s) =>
      prisma.user.upsert({
        where: { email: s.email },
        update: {},
        create: {
          fullName: s.name, email: s.email, passwordHash,
          role: Role.student, organizationId: org.id,
          studentId: s.sid, emailVerifiedAt: new Date(),
        },
      })
    )
  )
  console.log(`✅ Users created: 1 super_admin, 2 staff, ${students.length} students`)

  // ── Question bank ─────────────────────────────────────────────────────────
  const bank = await prisma.questionBank.upsert({
    where: { id: 'seed-bank-csc' },
    update: {},
    create: { id: 'seed-bank-csc', organizationId: org.id, name: 'Computer Science Question Bank' },
  })

  // ── Exam ──────────────────────────────────────────────────────────────────
  const exam = await prisma.exam.upsert({
    where: { id: 'seed-exam-intro-cs' },
    update: {},
    create: {
      id: 'seed-exam-intro-cs',
      organizationId: org.id,
      title: 'Introduction to Computer Science — 2025/2026',
      description: 'First semester examination covering fundamentals of computer science.',
      examType: ExamType.standard,
      duration: 90,
      startTime: new Date(Date.now() - 1000 * 60),      // started 1 minute ago
      endTime:   new Date(Date.now() + 1000 * 60 * 89), // ends in 89 minutes
      passMark: 50, totalMarks: 30,
      status: ExamStatus.active,
      isPublished: true,
      proctoringLevel: ProctorLevel.basic,
      createdBy: admin.id,
      gradingSchemeId: gradingScheme.id,
      settings: {
        randomizeQuestions:    true,
        randomizeOptions:      true,
        showResultImmediately: false,
        maxAttempts:           1,
        allowReview:           true,
        retakeCooldownMinutes: 0,
        bestAttemptStrategy:   'highest',
        resultReleaseMode:     'manual',
        resultReleaseAt:       null,
        maxExtensionMinutes:   30,
      },
    },
  })

  // ── Questions ─────────────────────────────────────────────────────────────
  await prisma.question.deleteMany({ where: { examId: exam.id } })

  await prisma.question.createMany({
    data: [
      {
        examId: exam.id, bankId: bank.id,
        type: QuestionType.mcq, difficulty: Difficulty.easy, marks: 2, orderIndex: 0,
        question: 'Which data structure follows the Last In, First Out (LIFO) principle?',
        options: [{ id: 'a', text: 'Queue' }, { id: 'b', text: 'Stack' }, { id: 'c', text: 'Tree' }, { id: 'd', text: 'Graph' }],
        correctAnswer: 'b',
        explanation: 'A Stack uses LIFO ordering — the last element added is the first removed.',
        tags: ['data-structures', 'stack'],
      },
      {
        examId: exam.id, bankId: bank.id,
        type: QuestionType.mcq, difficulty: Difficulty.medium, marks: 2, orderIndex: 1,
        question: 'What is the worst-case time complexity of binary search?',
        options: [{ id: 'a', text: 'O(n)' }, { id: 'b', text: 'O(n²)' }, { id: 'c', text: 'O(log n)' }, { id: 'd', text: 'O(1)' }],
        correctAnswer: 'c',
        explanation: 'Binary search halves the search space each iteration, giving O(log n).',
        tags: ['algorithms', 'searching'],
      },
      {
        examId: exam.id, bankId: bank.id,
        type: QuestionType.true_false, difficulty: Difficulty.easy, marks: 1, orderIndex: 2,
        question: 'TCP (Transmission Control Protocol) is a connectionless protocol.',
        options: [{ id: 'true', text: 'True' }, { id: 'false', text: 'False' }],
        correctAnswer: 'false',
        explanation: 'TCP is connection-oriented. UDP is connectionless.',
        tags: ['networking', 'protocols'],
      },
      {
        examId: exam.id, bankId: bank.id,
        type: QuestionType.fill_blank, difficulty: Difficulty.medium, marks: 2, orderIndex: 3,
        question: 'A _______ is a non-linear data structure where each node has at most two children.',
        correctAnswer: 'binary tree',
        tags: ['data-structures', 'trees'],
      },
      {
        examId: exam.id, bankId: bank.id,
        type: QuestionType.mcq, difficulty: Difficulty.hard, marks: 3, orderIndex: 4,
        question: 'Which SOLID principle states that a class should have only one reason to change?',
        options: [
          { id: 'a', text: 'Open/Closed Principle' },
          { id: 'b', text: 'Single Responsibility Principle' },
          { id: 'c', text: 'Liskov Substitution Principle' },
          { id: 'd', text: 'Interface Segregation Principle' },
        ],
        correctAnswer: 'b',
        tags: ['oop', 'solid'],
      },
      {
        examId: exam.id, bankId: bank.id,
        type: QuestionType.theory, difficulty: Difficulty.hard, marks: 10, orderIndex: 5,
        question: 'Explain Big-O notation and its importance in algorithm analysis. Provide examples of O(1), O(n), and O(n²) algorithms.',
        correctAnswer: 'Key points: Definition of Big-O as worst-case upper bound. O(1) example: array access by index. O(n) example: linear search. O(n²) example: bubble sort. Importance: enables comparison of algorithm efficiency independent of hardware.',
        tags: ['algorithms', 'complexity-analysis'],
      },
    ],
  })
  console.log('✅ Questions created: 6')

  // ── Enroll students ───────────────────────────────────────────────────────
  await prisma.examEnrollment.createMany({
    data: students.map((s) => ({ examId: exam.id, userId: s.id })),
    skipDuplicates: true,
  })
  console.log(`✅ Enrolled ${students.length} students`)

  // ── Update exam totalMarks to match actual questions ───────────────────────
  await prisma.exam.update({
    where: { id: exam.id },
    data: { totalMarks: 2 + 2 + 1 + 2 + 3 + 10 }, // 20
  })

  console.log('\n🎉 Seed complete!\n')
  console.log('Login credentials (password: Password123! for all except super admin)')
  console.log('  Super Admin:  superadmin@examcore.ng  /  SuperAdmin123!')
  console.log('  Admin:        admin@unilag.edu.ng     /  Password123!')
  console.log('  Examiner:     examiner@unilag.edu.ng  /  Password123!')
  console.log('  Student:      adaeze@student.unilag.edu.ng  /  Password123!')
}

main()
  .catch((e) => { console.error('❌ Seed failed:', e); process.exit(1) })
  .finally(() => prisma.$disconnect())
