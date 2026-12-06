#pragma once
#include <string>
namespace nova {
// Cloud interfaces only. No network calls are made in this build; licensing/auth
// require a backend + legal review before any implementation (see SECURITY_POLICY.md).
struct LicenseInfo { std::string tier = "Trial"; bool valid = false; };
class LicensingService {
public:
  LicenseInfo checkLocal() const { return {}; } // honest: not configured
  std::string statusMessage() const { return "Licensing backend not configured in this build."; }
};
} // namespace nova
