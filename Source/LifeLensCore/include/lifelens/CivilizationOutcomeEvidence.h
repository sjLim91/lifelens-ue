#pragma once

#include <string_view>

namespace lifelens {

// Exact Core-authored civilization outcome text; callers still validate
// owner, source, time and typed action tags before trusting a receipt.
inline bool matchesCoreCivilizationOutcomeText(
    std::string_view text,std::string_view key,bool success)
{
    const auto removePrefix=[](std::string_view& input,std::string_view prefix){
        if(input.substr(0,prefix.size())!=prefix) return false;
        input.remove_prefix(prefix.size());
        return true;
    };
    if(!removePrefix(text,"실제 문명 행동 ") ||!removePrefix(text,key)) return false;
    if(success) return text==" 수행에 성공했다";
    if(!removePrefix(text," 수행을 시도했지만 실패했다")) return false;
    if(text.empty()) return true;
    if(!removePrefix(text," (직접 확인한 원인: ")) return false;
    return text=="source-removed)" ||text=="source-exhausted)"
        ||text=="container-missing)" ||text=="access-unavailable)";
}

} // namespace lifelens
