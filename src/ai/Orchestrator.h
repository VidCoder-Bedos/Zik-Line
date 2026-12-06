#pragma once
#include <string>
#include <vector>
namespace nova {
enum class Permission { ReadProject, GenerateMidi, ModifyProject, ExportAudio, Cloud };
struct AiRequest { std::string prompt; Permission required = Permission::GenerateMidi; bool userApproved = false; };
struct AiResponse { bool allowed=false; std::string message; std::vector<std::string> proposedActions; };
// Controlled tool gateway: AI never touches the project directly; every action needs
// an explicit permission + user approval + preview (see documentation/TECHNICAL_ARCHITECTURE.md).
class Orchestrator {
public:
  AiResponse handle(const AiRequest& req) const;
};
} // namespace nova
