# SkillHill — Codebase Standards & Engineering Conventions

## 1. General Principles

1. **The 600-Line Component Hard Limit**: No single file across frontend or backend may exceed 600 lines. Break large components into subcomponents, hooks, or separate services before adding features.
2. **TypeScript Everywhere**: All code must be strictly typed. Implicit `any` is forbidden.
3. **No Dead or Duplicate Code**: Reusable UI components belong strictly in `packages/ui`. Shared types and schemas belong in `packages/contracts`.

---

## 2. Backend Module Architecture

Domain modules in `apps/api/src/modules/` follow a uniform 7-file convention:

```text
[module]/
├── [module].routes.ts        # Route definitions, rate limiters, auth middleware
├── [module].controller.ts    # Request unwrapping, response envelope creation
├── [module].service.ts       # Domain logic, invariants, error throwing
├── [module].repository.ts    # Database access (Mongoose / Redis)
├── [module].schema.ts        # Zod validation schemas
├── [module].types.ts         # Module-specific internal types
└── [module].service.test.ts  # Isolated unit tests
```

### Layer Responsibilities & Prohibitions

- **Routes**:
  - Must validate request bodies and queries using Zod schemas.
  - Must apply authentication (`requireAuth`) and authorization (`requireRole`) middleware.
  - Must NOT contain database queries or business calculations.
- **Controllers**:
  - Must unwrap `req.body`, `req.params`, `req.query`, and pass to services.
  - Must return `ApiResponse<T>` envelopes.
  - Must delegate all error handling to Express `next(err)`.
- **Services**:
  - Encapsulate all business rules and financial invariants.
  - Must throw `AppError` on domain rule violations (e.g., `AppError.badRequest()`).
  - Cross-module calls must go through another service, not direct database queries into other domain collections.
- **Repositories**:
  - Encapsulate all Mongoose models, queries, and transactions.
  - Never place HTTP-related logic or response building in repositories.

---

## 3. Frontend Architecture (`apps/web`)

1. **Route Groups**:
   - `(site)`: Public, marketing, and player routes (e.g. `/contests`, `/problems`, `/profile`, `/wallet`).
   - `(admin)`: Staff-only operational routes (e.g. `/admin`, `/admin/problems`).
2. **Component Separation**:
   - `components/`: Domain-specific components under 300 lines each.
   - Page files (`page.tsx`): Lean entry points that assemble section components.
3. **API Communication**:
   - Use `apps/web/src/lib/api-client.ts` with typed promises and credentials enabled.

---

## 4. Error Handling Conventions

All API errors conform to the standard `ApiErrorResponse` schema:

```json
{
  "success": false,
  "error": {
    "message": "Human-actionable description",
    "code": "ERROR_CODE_SNAKE_CASE",
    "statusCode": 400,
    "details": [
      { "field": "email", "message": "Invalid email address" }
    ],
    "requestId": "uuid-v4",
    "timestamp": "2026-10-18T00:00:00.000Z"
  }
}
```

Never return raw internal exceptions or database error objects to the client.

---

## 5. Currency & Financial Standards

1. All money values in database records, validation schemas, and calculation functions are **strictly integers in paise** (`Paise = number`).
2. 100 paise = ₹1 INR.
3. Display formatting must use `formatInr(amountPaise)` from `@skillhill/contracts`. Never hand-roll currency string concatenation.
4. UI displays must always use the Tailwind utility `tabular-nums` for aligned financial and metric readability.
