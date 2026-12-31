# YUNZII B98 PRO Studio (`web/`)

Zero-dependency offline configurator for the YUNZII B98 PRO Vial firmware over the custom `0xFB` Raw HID subprotocol and VialRGB (`0x07..0x09`).

## Running Locally

WebHID and native ES modules require a local HTTP origin (browsers block `navigator.hid` and ES module imports over `file://`):

```bash
python3 -m http.server 8080 -d web
```

Open `http://localhost:8080` in a Chromium-based browser (Chrome, Edge, Brave, Opera), switch the keyboard rear mode switch to **USB**, and click **Connect USB**.

To preview themes, layouts, and Per-Key editing without hardware attached, click **Demo mode** in the header (powered by `MockTransport`, an in-memory emulator of the 32-byte `0xFB` and VialRGB HID protocol).

## Transport Abstraction

All protocol modules (`src/protocol/proto_fb.js`, `src/protocol/vialrgb.js`) talk exclusively to `HidTransport.exchange(Uint8Array(32))`:

- `src/transport/webhid_transport.js` -- browser WebHID backend (`VID 0xFFFE`, `PID 0x00AA`, `usagePage 0xFF60`, `usage 0x61`) with a serialized FIFO exchange queue.
- `src/transport/mock_transport.js` -- offline device simulator used for Demo mode and `tests/test_web_proto.mjs`.
- Future Phase 4 desktop wrapper: drop in a `tauri_transport.js` forwarding `exchange()` to Rust `hidapi` without modifying protocol, state, or UI code.
