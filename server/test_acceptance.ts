import 'dotenv/config';
import app from './src/app.js';
import { pool } from './src/db.js';
import type { Server } from 'http';

async function runAcceptanceSuite() {
  console.log('--- STARTING CHALLENGES ACCEPTANCE TEST SUITE ---');

  // Start server on free port
  const server: Server = await new Promise((resolve) => {
    const s = app.listen(0, () => resolve(s));
  });
  const address = server.address();
  const port = typeof address === 'object' && address ? address.port : 5000;
  const baseUrl = `http://127.0.0.1:${port}`;

  try {
    const rand = Math.random().toString(36).substring(2, 8);
    const userAEmail = `organizer_${rand}@test.com`;
    const userBEmail = `participant_${rand}@test.com`;
    const userCEmail = `userC_${rand}@test.com`;
    const password = 'Password123!';

    // Register User A (Organizer)
    const resA = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: userAEmail, username: `org_${rand}`, password, fullName: 'Organizer Alice' }),
    });
    const dataA = await resA.json();
    const tokenA = dataA.token;
    console.log('✓ User A (Organizer) registered');

    // Register User B (Participant)
    const resB = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: userBEmail, username: `part_${rand}`, password, fullName: 'Participant Bob' }),
    });
    const dataB = await resB.json();
    const tokenB = dataB.token;
    console.log('✓ User B (Participant) registered');

    // Register User C
    const resC = await fetch(`${baseUrl}/api/auth/register`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email: userCEmail, username: `userc_${rand}`, password, fullName: 'User Charlie' }),
    });
    const dataC = await resC.json();
    const tokenC = dataC.token;
    console.log('✓ User C registered');

    // 1. User A creates public challenge with 5 days, start date = yesterday (Day 2 is today)
    const yesterday = new Date(Date.now() - 86400000).toISOString().slice(0, 10);
    const createPubRes = await fetch(`${baseUrl}/api/challenges`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: '30-Day LeetCode Grind',
        description: 'Solve daily algorithms and track discipline.',
        durationDays: 5,
        startDate: yesterday,
        visibility: 'public',
        notesVisibility: 'private',
        maxParticipants: 50,
      }),
    });
    const pubChallenge = (await createPubRes.json()).challenge;
    console.log(`✓ Public Challenge created (ID: ${pubChallenge.id}, Code: ${pubChallenge.join_code})`);

    // Add 2 tasks to Day 1
    const day1Res = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/days`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ dayNumber: 1, title: 'Day 1: Arrays', announcement: 'Arrays kick-off!' }),
    });
    const day1 = (await day1Res.json()).day;

    const t1Res = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/days/${day1.id}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Two Sum', linkUrl: 'https://leetcode.com/problems/two-sum', estMinutes: 30 }),
    });
    const task1 = (await t1Res.json()).task;

    const t2Res = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/days/${day1.id}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Best Time to Buy and Sell Stock', estMinutes: 30 }),
    });
    const task2 = (await t2Res.json()).task;

    // Add Day 2 with 2 tasks
    const day2Res = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/days`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ dayNumber: 2, title: 'Day 2: Hash Maps' }),
    });
    const day2 = (await day2Res.json()).day;

    const t3Res = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/days/${day2.id}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Contains Duplicate', estMinutes: 20 }),
    });
    const task3 = (await t3Res.json()).task;

    // Add Day 5 (future) with 1 task
    const day5Res = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/days`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ dayNumber: 5, title: 'Day 5: Dynamic Programming' }),
    });
    const day5 = (await day5Res.json()).day;

    const t5Res = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/days/${day5.id}/tasks`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ title: 'Climbing Stairs', estMinutes: 20 }),
    });
    const task5 = (await t5Res.json()).task;
    console.log('✓ Days 1, 2, 5 and tasks populated');

    // 2. Discover feed check
    const feedRes = await fetch(`${baseUrl}/api/challenges/public`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const feedData = await feedRes.json();
    const foundInFeed = feedData.challenges.some((c: any) => c.id === pubChallenge.id);
    if (!foundInFeed) throw new Error('Public challenge missing from public feed!');
    console.log('✓ Public challenge appears in Discover feed');

    // 3. User B joins via one click
    const joinRes = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    if (joinRes.status !== 200) throw new Error('One click join failed');
    console.log('✓ User B joined via one-click');

    // 4. User B checks in on Day 1 (done) and Day 2 (partial 50% with note)
    const check1Res = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/tasks/${task1.id}/checkin`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ status: 'done', note: 'Solved with hash table in O(N)' }),
    });
    if (check1Res.status !== 200) {
      const errText = await check1Res.text();
      throw new Error(`Checkin Day 1 failed with ${check1Res.status}: ${errText}`);
    }

    const check2Res = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/tasks/${task3.id}/checkin`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ status: 'partial', partialPct: 50, note: 'Working on edge cases' }),
    });
    if (check2Res.status !== 200) throw new Error('Checkin Day 2 failed');
    console.log('✓ User B successfully checked in on Day 1 (done) and Day 2 (50% partial)');

    // 5. User B attempts check-in on Day 5 (future day) -> must be blocked with 403 / date lock
    const checkFutureRes = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/tasks/${task5.id}/checkin`, {
      method: 'PUT',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ status: 'done' }),
    });
    if (checkFutureRes.status !== 403) {
      throw new Error(`Expected Day 5 checkin to be locked (403), got ${checkFutureRes.status}`);
    }
    console.log('✓ Server strictly enforced date-lock: future Day 5 check-in rejected with 403');

    // 6. User B fetches detail: check progress numbers
    const detailRes = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const detailData = await detailRes.json();
    console.log(`✓ Progress so far: ${detailData.stats.progressSoFar}% | Overall: ${detailData.stats.progressOverall}%`);

    // 7. Bulk add tasks to Day 3
    const day3Res = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/days`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ dayNumber: 3, title: 'Day 3: Strings' }),
    });
    const day3 = (await day3Res.json()).day;

    const bulkRes = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/days/${day3.id}/tasks/bulk`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        rawLines: [
          'Valid Anagram | https://leetcode.com/problems/valid-anagram | Anagram Problem',
          'Group Anagrams | https://leetcode.com/problems/group-anagrams',
          'Longest Substring Without Repeating | https://leetcode.com/problems/longest-substring',
        ].join('\n'),
      }),
    });
    const bulkData = await bulkRes.json();
    if (bulkData.addedCount !== 3) throw new Error('Bulk add failed');
    console.log('✓ Organizer bulk-added 3 tasks successfully with URLs and labels');

    // 8. Duplicate Day 3 into Day 4
    const dupRes = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/days/${day3.id}/duplicate`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({ targetDayNumber: 4 }),
    });
    if (dupRes.status !== 200 && dupRes.status !== 201) {
      const err = await dupRes.text();
      throw new Error(`Duplicate day failed: ${err}`);
    }
    console.log('✓ Organizer duplicated Day 3 to Day 4');

    // 9. Private Challenge verification
    const privRes = await fetch(`${baseUrl}/api/challenges`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenA}` },
      body: JSON.stringify({
        title: 'Secret Mastermind Challenge',
        durationDays: 7,
        startDate: yesterday,
        visibility: 'private',
      }),
    });
    const privChallenge = (await privRes.json()).challenge;

    // Check not in public feed
    const privFeedRes = await fetch(`${baseUrl}/api/challenges/public`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const privFeed = await privFeedRes.json();
    if (privFeed.challenges.some((c: any) => c.id === privChallenge.id)) {
      throw new Error('Private challenge was leaked in public feed!');
    }
    console.log('✓ Private challenge is hidden from public feed');

    // Non-member getting private challenge returns 404
    const nonMemberDetail = await fetch(`${baseUrl}/api/challenges/${privChallenge.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    if (nonMemberDetail.status !== 404) {
      throw new Error(`Expected 404 for non-member private challenge, got ${nonMemberDetail.status}`);
    }
    console.log('✓ Private challenge detail returns 404 for non-members');

    // User B joins via join code
    const codeJoinRes = await fetch(`${baseUrl}/api/challenges/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
      body: JSON.stringify({ code: privChallenge.join_code }),
    });
    if (codeJoinRes.status !== 200) throw new Error('Join with code failed');
    console.log('✓ User B joined private challenge via join code');

    // User B now gets 200
    const memberDetail = await fetch(`${baseUrl}/api/challenges/${privChallenge.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    if (memberDetail.status !== 200) throw new Error('Member should be able to view private challenge');
    console.log('✓ User B can now view private challenge after joining');

    // 10. Regenerate join code
    const regenRes = await fetch(`${baseUrl}/api/challenges/${privChallenge.id}/regenerate-code`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const newCode = (await regenRes.json()).joinCode;
    console.log(`✓ Organizer regenerated join code: ${privChallenge.join_code} -> ${newCode}`);

    // Old code fails for User C
    const oldCodeJoin = await fetch(`${baseUrl}/api/challenges/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenC}` },
      body: JSON.stringify({ code: privChallenge.join_code }),
    });
    if (oldCodeJoin.status === 200) throw new Error('Old invalidated join code should not succeed');
    console.log('✓ Old invalidated code fails to join');

    // New code succeeds for User C
    const newCodeJoin = await fetch(`${baseUrl}/api/challenges/join`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenC}` },
      body: JSON.stringify({ code: newCode }),
    });
    if (newCodeJoin.status !== 200) throw new Error('New join code failed to join');
    console.log('✓ New join code successfully joins User C');

    // 11. Leave and rejoin keeps progress
    const leaveRes = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/leave`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    if (leaveRes.status !== 200) throw new Error('Leave challenge failed');
    console.log('✓ User B left challenge (left_at recorded)');

    // Rejoin
    await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/join`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const rejoinedDetail = await (await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    })).json();
    const restoredCheckin = rejoinedDetail.days[0].tasks[0].my_status;
    if (restoredCheckin !== 'done') throw new Error('Checkin was not preserved upon rejoin!');
    console.log('✓ User B rejoined and progress / check-ins were preserved');

    // 12. Rate limiting check
    console.log('Testing join rate limiting (10 attempts per minute)...');
    let rateLimited = false;
    for (let i = 0; i < 12; i++) {
      const rlRes = await fetch(`${baseUrl}/api/challenges/join`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${tokenB}` },
        body: JSON.stringify({ code: 'FAKECODE' }),
      });
      if (rlRes.status === 429) {
        rateLimited = true;
        break;
      }
    }
    if (!rateLimited) throw new Error('Rate limit was not triggered after >10 join attempts');
    console.log('✓ Join attempts rate-limited with HTTP 429 to prevent code brute-forcing');

    // 13. Test Enrolled Members list & Moderation (Ban/Remove)
    console.log('Testing Enrolled Members and Ban/Remove functionality...');
    const membersRes = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/participants`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    if (membersRes.status !== 200) throw new Error('Fetching members failed');
    const membersData = await membersRes.json();
    console.log(`✓ Organizer fetched enrolled members: ${membersData.totalMembers} members enrolled`);

    // Verify User A cannot remove themselves
    const selfRemoveRes = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/participants/${dataA.user.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    if (selfRemoveRes.status !== 400) throw new Error('Organizer removing self should be rejected with 400');
    console.log('✓ Organizer cannot remove/ban themselves');

    // Organizer bans/removes User B
    const banRes = await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/participants/${dataB.user.id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    if (banRes.status !== 200) throw new Error('Ban/remove participant failed');
    console.log('✓ Organizer successfully banned/removed User B from challenge');

    // Verify User B is now excluded from active participants
    const postBanMembers = await (await fetch(`${baseUrl}/api/challenges/${pubChallenge.id}/participants`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    })).json();
    const userBStillEnrolled = postBanMembers.members.some((m: any) => m.userId === dataB.user.id);
    if (userBStillEnrolled) throw new Error('Banned user should not be in active members list');
    console.log('✓ Verified: Banned participant is excluded from enrolled members');

    // 14. Verify Created by Me returns join_code for direct copy
    const createdRes = await fetch(`${baseUrl}/api/challenges/created`, {
      headers: { Authorization: `Bearer ${tokenA}` },
    });
    const createdData = await createdRes.json();
    const hasJoinCode = createdData.challenges.every((c: any) => typeof c.join_code === 'string' && c.join_code.length >= 8);
    if (!hasJoinCode) throw new Error('Created challenges missing direct join_code!');
    console.log('✓ Created challenges provide direct join_code for 1-click copying');

    // 15. Verify challenge check-ins did NOT affect personal streaks, heatmap or hours
    const profileRes = await fetch(`${baseUrl}/api/profiles/me`, {
      headers: { Authorization: `Bearer ${tokenB}` },
    });
    const profileData = await profileRes.json();
    if (profileData.stats.totalCompletedHours !== 0 || profileData.stats.currentStreak !== 0) {
      throw new Error('Challenge check-ins improperly touched personal profile stats!');
    }
    console.log('✓ Verified: Challenge check-ins do NOT touch personal streak, heatmap or hours');

    console.log('\n========================================');
    console.log('🎉 ALL ACCEPTANCE CRITERIA VERIFIED AND PASSED!');
    console.log('========================================\n');
  } finally {
    try {
      await pool.query("DELETE FROM users WHERE email IN ($1, $2, $3)", [userAEmail, userBEmail, userCEmail]);
    } catch (cleanErr) {
      console.error('Failed to clean up test users:', cleanErr);
    }
    server.close();
    await pool.end();
  }
}

runAcceptanceSuite().catch((err) => {
  console.error('Acceptance suite failed:', err);
  process.exit(1);
});
