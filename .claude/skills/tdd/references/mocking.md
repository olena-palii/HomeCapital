# When to Mock

**System boundaries only:**

- External APIs (payment, email, etc.)
- Databases — prefer real in-memory DB (`memoryDb()`); mock as last resort
- Time / randomness
- File system (sometimes)

**Don't mock:**

- Your own classes/modules
- Internal collaborators (repositories, services you own)
- Anything you control
