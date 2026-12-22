# Online requests

## Purpose

Every feature that goes online (fetching exchange rates, stock prices, and the operations of a bank)
sends its requests the same way, so a slow, broken, or rate-limited online
source is handled once and is not flooded with requests. Features decide
what to do with a failed request, such as falling back to stored data or showing an error.

The [app updates](app-updates.md) are the one exception: their requests to GitHub are sent by the updater itself, at
most once an hour, and do not go through this queue.

## Workflow

1. A feature asks for data from an online source.
2. The request waits for its turn in the queue.
3. If the source or that exact address is on cooldown after an earlier
   failure, the request fails at once as a cooldown error and nothing is
   sent.
4. If the app is offline, the request fails at once as offline and nothing
   is sent.
5. Otherwise the request is sent.
6. On success the data is returned and cooldowns are reset.
7. On failure the request may be retried once, then a cooldown starts that
   depends on the kind of failure.

## Rules

### Sending

- [ ] Requests to one source are sent one at a time, in the order they
      were made.
- [ ] Requests to different sources do not wait for each other.
- [ ] A feature can set the shortest time between two requests of one owner, such as a token of a bank. The requests
      to Monobank of one token are 61 seconds apart, and while one waits, the other requests to Monobank wait
      behind it. Requests to Wise of one token are one second apart.
- [ ] A feature can cancel a request that waits for its turn: it is not sent. A request under a cooldown is refused
      without waiting for the turn of its owner.
- [ ] Identical requests made while one is already waiting or running
      share its result, so only one request is sent. Requests of different owners are never identical.
- [ ] A request that takes too long is stopped and counts as source not
      reachable.

### Kinds of failure

| Kind                 | When                                                                       | What goes on cooldown        |
| -------------------- | -------------------------------------------------------------------------- | ---------------------------- |
| Offline              | The computer reports no network                                            | Nothing                      |
| Throttled            | The source reports too many requests (HTTP 429)                            | Every request to that source |
| Source not reachable | No answer: no connection, address not found, or too slow                   | Every request to that source |
| Server error         | HTTP 501-599                                                               | Every request to that source |
| Request error        | HTTP 500, any other non-success status, or an invalid or unexpected answer | Only that exact address      |

- [ ] HTTP 500 counts as a request error, because it is often a problem
      with that one request (for example, invalid input) rather than the
      whole source.

### Offline

- [ ] While the computer reports no network, every request fails at once
      as offline and nothing is sent.
- [ ] Offline starts no cooldown: as soon as the network is back,
      requests are sent again, unless a cooldown from an earlier failure is
      still running.
- [ ] Cooldowns are checked before offline: while on cooldown, a request
      fails as a cooldown error even if the computer is offline.

### Retry

- [ ] A failed request that only reads data (GET) is retried once right
      away by default.
- [ ] A request that changes data is not retried by default.
- [ ] Each feature can choose how many times its requests are retried.
- [ ] Requests to a bank are not retried.
- [ ] Throttled requests are not retried.

### Cooldowns

- [ ] While on cooldown, a request fails at once as a cooldown error and
      nothing is sent. Its message says when the cooldown ends and which
      failure started it, for example: `On cooldown until 14:05:30 after an earlier failure: HTTP 503 https://...`.
- [ ] When throttled, every request to that source is on cooldown for the time
      the source asks for (`Retry-After`), or 15 minutes when it does not say.
      Other cooldowns are not changed.
- [ ] After a source-not-reachable or server error (and its retries), every
      request to that source goes on cooldown.
- [ ] After a request error (and its retries), only requests to that exact
      address go on cooldown, so other requests to the same source keep working.
- [ ] A cooldown grows with each failure in a row: 2 seconds, 30 seconds,
      5 minutes, then 15 minutes for every further failure.
- [ ] A success resets the cooldown of its source and of its address.
- [ ] Cooldowns are kept only while the app runs; they reset on restart.
