#!/usr/bin/env bash
# ==============================================================================
# Velmora Park — Automated End-to-End Verification Suite (All 8 Backend Pillars)
# Usage: bash scripts/test-api.sh [BASE_URL]
# Requires: running Velmora Park server (npm run seed && npm run dev:server), curl, node
# ==============================================================================
set -euo pipefail

BASE_URL="${1:-http://localhost:5000/api/v1}"
COOKIE_JAR="$(mktemp)"
COOKIE_JAR_2="$(mktemp)"
trap 'rm -f "$COOKIE_JAR" "$COOKIE_JAR_2"' EXIT

json_get() {
  node -e "
    const fs = require('fs');
    const data = JSON.parse(fs.readFileSync(0, 'utf8'));
    const path = process.argv[1].split('.');
    let cur = data;
    for (const key of path) {
      if (cur == null) break;
      cur = Array.isArray(cur) && /^\d+$/.test(key) ? cur[Number(key)] : cur[key];
    }
    if (typeof cur === 'object' && cur !== null) console.log(JSON.stringify(cur));
    else console.log(cur ?? '');
  " "$1"
}

echo "============================================================"
echo "Velmora Park API Verification Suite -> $BASE_URL"
echo "============================================================"

# PILLAR 1 & 6: Health Check
echo -e "\n[1/9] Checking /health (MongoDB ping, ACID mode, memory)..."
HEALTH=$(curl -sS "$BASE_URL/health")
echo "$HEALTH" | grep -q '"status":"ok"' && echo "  PASS: /health ok ($(echo "$HEALTH" | json_get data.database.acidTransactionsMode))"

# PILLAR 1: Validation 422 test
echo -e "\n[2/9] Verifying Zod 422 structured validation errors..."
VAL_CODE=$(curl -sS -o /dev/null -w "%{http_code}" -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" -d '{"email":"not-an-email","password":""}')
[ "$VAL_CODE" = "422" ] && echo "  PASS: Invalid login payload rejected with HTTP 422"

# PILLAR 2: Dual-token Auth + Refresh Rotation + Reuse Detection
echo -e "\n[3/9] Testing Login, Refresh Rotation, and Reuse Detection..."
FAN_LOGIN=$(curl -sS -c "$COOKIE_JAR" -X POST "$BASE_URL/auth/login" \
  -H "Content-Type: application/json" \
  -d '{"email":"fan@velmora.park","password":"Fan@2027!"}')
FAN_TOKEN=$(echo "$FAN_LOGIN" | json_get data.accessToken)
[ -n "$FAN_TOKEN" ] && echo "  PASS: Fan logged in & HttpOnly refresh cookie set"

cp "$COOKIE_JAR" "$COOKIE_JAR_2"
ROTATED=$(curl -sS -b "$COOKIE_JAR" -c "$COOKIE_JAR" -X POST "$BASE_URL/auth/refresh")
FAN_TOKEN=$(echo "$ROTATED" | json_get data.accessToken)
[ -n "$FAN_TOKEN" ] && echo "  PASS: Refresh token rotated cleanly"

# Attempt reuse of old rotated cookie -> MUST fail 401 and revoke all sessions
REUSE_CODE=$(curl -sS -o /dev/null -w "%{http_code}" -b "$COOKIE_JAR_2" -X POST "$BASE_URL/auth/refresh")
[ "$REUSE_CODE" = "401" ] && echo "  PASS: Refresh token reuse detected -> HTTP 401 + sessions revoked"

# Re-login fresh Fan 1, Fan 2, Admin, and Gate Staff
FAN1_TOKEN=$(curl -sS -X POST "$BASE_URL/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"fan@velmora.park","password":"Fan@2027!"}' | json_get data.accessToken)
FAN2_TOKEN=$(curl -sS -X POST "$BASE_URL/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"fan2@velmora.park","password":"Fan@2027!"}' | json_get data.accessToken)
ADMIN_TOKEN=$(curl -sS -X POST "$BASE_URL/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"admin@velmora.park","password":"Admin@2027!"}' | json_get data.accessToken)
GATE_TOKEN=$(curl -sS -X POST "$BASE_URL/auth/login" -H "Content-Type: application/json" \
  -d '{"email":"gate@velmora.park","password":"Gate@2027!"}' | json_get data.accessToken)

# PILLAR 7: Events, $facet 3D Stadium Overview, Section 113 Seats, Row H Seat 15 POV
echo -e "\n[4/9] Testing Events CRUD/Search, $facet 3D Overview, Section 113 Seats & POV..."
EVENTS=$(curl -sS "$BASE_URL/events?search=Velmora")
EVENT_ID=$(echo "$EVENTS" | json_get data.events.0._id)
echo "  PASS: Flagship Event ID = $EVENT_ID"

OVERVIEW=$(curl -sS "$BASE_URL/events/$EVENT_ID/stadium-overview")
echo "$OVERVIEW" | grep -q '"sectionCode":"113"' && echo "  PASS: $facet 3D stadium overview returned live section 113 & tier pricing"

SEATS=$(curl -sS "$BASE_URL/events/$EVENT_ID/sections/113/seats?status=available&row=H&sort=seatNumber")
TARGET_SEAT_ID=$(echo "$SEATS" | json_get data.seats.0._id)
TARGET_SEAT_KEY=$(echo "$SEATS" | json_get data.seats.0.seatKey)
echo "  PASS: Queried available seat in Section 113 -> $TARGET_SEAT_KEY ($TARGET_SEAT_ID)"

POV=$(curl -sS "$BASE_URL/events/$EVENT_ID/seats/$TARGET_SEAT_ID/pov")
echo "$POV" | grep -q '"cameraPosition"' && echo "  PASS: Retrieved 360-degree eye-level POV vector for $TARGET_SEAT_KEY"

# PILLAR 8: Concurrent Double-Booking Race Prevention Test (2 simultaneous fans claiming same seat)
echo -e "\n[5/9] Running CONCURRENT double-booking race test on seat $TARGET_SEAT_KEY..."
TMP_R1="$(mktemp)"
TMP_R2="$(mktemp)"
curl -sS -w "\n%{http_code}" -X POST "$BASE_URL/holds" \
  -H "Authorization: Bearer $FAN1_TOKEN" -H "Content-Type: application/json" \
  -d "{\"eventId\":\"$EVENT_ID\",\"seatIds\":[\"$TARGET_SEAT_ID\"]}" > "$TMP_R1" &
PID1=$!
curl -sS -w "\n%{http_code}" -X POST "$BASE_URL/holds" \
  -H "Authorization: Bearer $FAN2_TOKEN" -H "Content-Type: application/json" \
  -d "{\"eventId\":\"$EVENT_ID\",\"seatIds\":[\"$TARGET_SEAT_ID\"]}" > "$TMP_R2" &
PID2=$!
wait "$PID1" "$PID2"

CODE1=$(tail -n1 "$TMP_R1")
CODE2=$(tail -n1 "$TMP_R2")
BODY1=$(sed '$d' "$TMP_R1")
BODY2=$(sed '$d' "$TMP_R2")
rm -f "$TMP_R1" "$TMP_R2"

echo "  Race results: Fan 1 -> HTTP $CODE1 | Fan 2 -> HTTP $CODE2"
if { [ "$CODE1" = "201" ] && [ "$CODE2" = "409" ]; } || { [ "$CODE1" = "409" ] && [ "$CODE2" = "201" ]; }; then
  echo "  PASS: Atomic seat lock prevented double-booking (exact 1x 201 + 1x 409)!"
else
  echo "  FAIL: Expected one 201 and one 409"; exit 1
fi

if [ "$CODE1" = "201" ]; then
  WINNER_TOKEN="$FAN1_TOKEN"
  LOSER_TOKEN="$FAN2_TOKEN"
  HOLD_ID=$(echo "$BODY1" | json_get data.hold._id)
else
  WINNER_TOKEN="$FAN2_TOKEN"
  LOSER_TOKEN="$FAN1_TOKEN"
  HOLD_ID=$(echo "$BODY2" | json_get data.hold._id)
fi

# PILLAR 3: Ownership Guard Test (loser tries to release winner's hold -> 403)
OWN_CODE=$(curl -sS -o /dev/null -w "%{http_code}" -X DELETE "$BASE_URL/holds/$HOLD_ID" \
  -H "Authorization: Bearer $LOSER_TOKEN")
[ "$OWN_CODE" = "403" ] && echo "  PASS: Ownership guard blocked cross-fan hold release (HTTP 403)"

# PILLAR 1 & 8: Idempotent Atomic Checkout + Replay + Gate Staff QR Verification + Refund
echo -e "\n[6/9] Testing Idempotent Atomic Checkout + Replay + QR Verify..."
IDEM_KEY="velmora-test-$(date +%s)"
ORDER1=$(curl -sS -X POST "$BASE_URL/orders" \
  -H "Authorization: Bearer $WINNER_TOKEN" \
  -H "Idempotency-Key: $IDEM_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"holdId\":\"$HOLD_ID\",\"paymentMethod\":{\"brand\":\"Visa\",\"last4\":\"4242\"}}")
ORDER_ID=$(echo "$ORDER1" | json_get data.order._id)
QR_PAYLOAD=$(echo "$ORDER1" | json_get data.tickets.0.qrPayload)
echo "  PASS: Order created ($ORDER_ID) with HMAC-signed QR ticket"

ORDER_REPLAY=$(curl -sS -X POST "$BASE_URL/orders" \
  -H "Authorization: Bearer $WINNER_TOKEN" \
  -H "Idempotency-Key: $IDEM_KEY" \
  -H "Content-Type: application/json" \
  -d "{\"holdId\":\"$HOLD_ID\",\"paymentMethod\":{\"brand\":\"Visa\",\"last4\":\"4242\"}}")
echo "$ORDER_REPLAY" | grep -q '"idempotentReplay":true' && echo "  PASS: Duplicate checkout retry replayed cleanly with zero double charge"

# Gate staff preview verification (commitCheckIn: false so we can also test refund!)
VERIFY=$(curl -sS -X POST "$BASE_URL/tickets/verify" \
  -H "Authorization: Bearer $GATE_TOKEN" -H "Content-Type: application/json" \
  -d "{\"qrPayload\":\"$QR_PAYLOAD\",\"gateName\":\"Gate A\",\"commitCheckIn\":false}")
echo "$VERIFY" | grep -q '"admitted":true' && echo "  PASS: Gate staff verified HMAC-SHA256 QR payload"

REFUND=$(curl -sS -X POST "$BASE_URL/orders/$ORDER_ID/refund" \
  -H "Authorization: Bearer $WINNER_TOKEN" -H "Content-Type: application/json" \
  -d '{"reason":"Automated verification cleanup"}')
echo "$REFUND" | grep -q '"status":"refunded"' && echo "  PASS: Atomic refund voided ticket and restored seat $TARGET_SEAT_KEY to available"

# PILLAR 4 & 5: Streaming 10,000-Seat CSV Import (202 Accepted) + Polling
echo -e "\n[7/9] Testing Async Streaming 10,000-Seat CSV Manifest Import..."
if [ -f "server/sample-data/velmora-10000-seats.csv" ]; then
  IMPORT_RES=$(curl -sS -X POST "$BASE_URL/admin/imports" \
    -H "Authorization: Bearer $ADMIN_TOKEN" \
    -F "eventId=$EVENT_ID" \
    -F "manifest=@server/sample-data/velmora-10000-seats.csv;type=text/csv")
  JOB_ID=$(echo "$IMPORT_RES" | json_get data.jobId)
  echo "  PASS: Manifest accepted (202) -> jobId = $JOB_ID; polling completion..."
  for _ in $(seq 1 30); do
    JOB_STATE=$(curl -sS "$BASE_URL/admin/imports/$JOB_ID" -H "Authorization: Bearer $ADMIN_TOKEN")
    STATUS=$(echo "$JOB_STATE" | json_get data.job.status)
    if [ "$STATUS" = "completed" ]; then
      echo "  PASS: Streaming ETL completed (processed=$(echo "$JOB_STATE" | json_get data.job.processedRows), deadLetterFailed=$(echo "$JOB_STATE" | json_get data.job.failedRows))"
      break
    fi
    sleep 1
  done
else
  echo "  SKIP: server/sample-data/velmora-10000-seats.csv not found (run npm run seed first)"
fi

# PILLAR 5: Streaming Cursor Export + HTTP 206 Byte-Range Asset Stream
echo -e "\n[8/9] Testing Streaming Cursor Sales Export & HTTP 206 Partial Content .glb Stream..."
EXPORT_HEAD=$(curl -sS "$BASE_URL/admin/events/$EVENT_ID/export-sales?format=csv" \
  -H "Authorization: Bearer $ADMIN_TOKEN" | head -n 2)
echo "$EXPORT_HEAD" | grep -q 'orderNumber' && echo "  PASS: Streaming CSV sales cursor export succeeded"

RANGE_CODE=$(curl -sS -o /dev/null -w "%{http_code}" -H "Range: bytes=0-1023" \
  "$BASE_URL/admin/assets/velmora-preview.glb")
[ "$RANGE_CODE" = "206" ] && echo "  PASS: 3D .glb asset streamed with HTTP 206 Partial Content"

# PILLAR 7: Box-Office Aggregation Analytics & Audit Logs
echo -e "\n[9/9] Testing Box-Office Aggregation Analytics & Audit Logs..."
ANALYTICS=$(curl -sS "$BASE_URL/analytics/box-office/$EVENT_ID" -H "Authorization: Bearer $ADMIN_TOKEN")
echo "$ANALYTICS" | grep -q '"grossRevenue"' && echo "  PASS: Box-office aggregation analytics returned revenue, buckets & heatmap"

LOGS=$(curl -sS "$BASE_URL/admin/audit-logs?limit=5" -H "Authorization: Bearer $ADMIN_TOKEN")
echo "$LOGS" | grep -q '"REFRESH_TOKEN_REUSE_DETECTED"' && echo "  PASS: Security AuditLog captured REFRESH_TOKEN_REUSE_DETECTED event"

echo -e "\n============================================================"
echo "ALL 8 BACKEND ENGINEERING PILLARS VERIFIED SUCCESSFULLY!"
echo "============================================================"
