# API Domain Modules Architecture

Every domain module within `apps/api/src/modules/` adheres strictly to the following 7-part file convention:

```text
[module_name]/
├── [module].routes.ts        # Express router, route paths, middleware chains
├── [module].controller.ts    # HTTP request unmarshalling, response marshalling
├── [module].service.ts       # Pure business rules and orchestration
├── [module].repository.ts    # Database access (Mongoose / Redis)
├── [module].schema.ts        # Zod validation schemas for requests/events
├── [module].types.ts         # Internal module types (extending @skillhill/contracts)
└── [module].service.test.ts  # Isolated unit and integration tests
```

## Architectural Boundaries

1. **Routes**:
   - MUST validate requests using Zod schemas via middleware before reaching controllers.
   - MUST declare explicit authentication (`requireAuth`) and authorization (`requireRole`) gates.
   - MUST NOT contain business logic or direct database queries.

2. **Controllers**:
   - Extract parameters (`req.params`, `req.query`, `req.body`, `req.user`).
   - Call the appropriate service method.
   - Return standard responses using `res.status().json(ApiResponse)`.
   - Never handle database transactions directly.

3. **Services**:
   - Encapsulate all business rules, calculations, and domain invariants.
   - Orchestrate calls between repositories and external adapters.
   - Throw typed `AppError` exceptions on domain failures (e.g. `AppError.conflict()`, `AppError.badRequest()`).
   - Cross-module calls must occur through service interfaces or domain events, never direct repository tampering.

4. **Repositories**:
   - Encapsulate all MongoDB queries, Mongoose operations, and Redis commands.
   - Enforce multi-document transactions where financial integrity or race-condition prevention is required.

5. **Financial Ledger Invariants**:
   - All balance operations MUST be conducted inside ACID transactions in the `wallet` module.
   - Amounts are strictly non-negative integers in paise (`Paise` = `number`).
