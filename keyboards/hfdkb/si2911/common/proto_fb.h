#pragma once

#include "quantum.h"

#define PROTO_FB_PREFIX 0xFB
#define PROTO_FB_VERSION 1

enum proto_fb_cmd {
    CMD_FB_GET_INFO              = 0x01,
    CMD_FB_GET_TELEMETRY         = 0x02,
    CMD_FB_GET_CFG               = 0x03,
    CMD_FB_SET_CFG               = 0x04,
    CMD_FB_PERKEY_GET_LAYER_INFO = 0x05,
    CMD_FB_PERKEY_READ_CHUNK     = 0x06,
    CMD_FB_PERKEY_WRITE_CHUNK    = 0x07,
    CMD_FB_PERKEY_COMMIT         = 0x08,
    CMD_FB_PERKEY_ERASE          = 0x09,
    CMD_FB_SET_RGB_FLAGS         = 0x0A,
};

enum proto_fb_status {
    PROTO_FB_OK                = 0x00,
    PROTO_FB_ERR_UNKNOWN_CMD   = 0x01,
    PROTO_FB_ERR_INVALID_ARG   = 0x02,
    PROTO_FB_ERR_FLASH_IO      = 0x03,
    PROTO_FB_ERR_CRC_MISMATCH  = 0x04,
    PROTO_FB_ERR_EMPTY         = 0x05,
    PROTO_FB_ERR_INVALID_STATE = 0x06,
};

void proto_fb_handle(uint8_t *data, uint8_t length);
