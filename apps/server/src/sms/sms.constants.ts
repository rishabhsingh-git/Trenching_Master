/**
 * SMS Configuration Constants
 * All SMS-related configuration values should be defined here
 * and loaded from environment variables with sensible defaults
 */

export class SmsConstants {
  // 2factor.in API Configuration
  static readonly API_BASE_URL = "https://2factor.in/API/V1";
  static readonly ADDON_SERVICES_PATH = "ADDON_SERVICES/SEND/TSMS";
  static readonly ADDON_SERVICES_BULK_PATH = "ADDON_SERVICES/SEND/Bulk";
  static readonly OTP_AUTOGEN_PATH = "SMS"; // For AUTOGEN endpoint: SMS/{phone}/AUTOGEN/{template}

  // Default values (can be overridden via environment variables)
  static readonly DEFAULT_SENDER_ID = "TFACTR";
  static readonly DEFAULT_OTP_TEMPLATE_NAME = "";
  static readonly DEFAULT_OTP_MESSAGE_FORMAT = "{OTP} is your OTP for phone verification at Trenching Master.";

  /**
   * Get API base URL with API key
   */
  static getApiUrl(apiKey: string, path: string): string {
    return `${this.API_BASE_URL}/${apiKey}/${path}`;
  }

  /**
   * Get single SMS endpoint URL (for transactional SMS)
   */
  static getSingleSmsUrl(apiKey: string): string {
    return this.getApiUrl(apiKey, this.ADDON_SERVICES_PATH);
  }

  /**
   * Get bulk SMS endpoint URL
   */
  static getBulkSmsUrl(apiKey: string): string {
    return this.getApiUrl(apiKey, this.ADDON_SERVICES_BULK_PATH);
  }

  /**
   * Get OTP AUTOGEN endpoint URL for SMS
   * Format: https://2factor.in/API/V1/{apiKey}/SMS/{phone}/AUTOGEN/{template}
   * Note: Use /SMS/ path (not /VOICE/) to ensure SMS delivery
   * 
   * Based on working example: /SMS/8010395957/AUTOGEN/TrenchingMaster_OTP_Verification
   * Phone format: 10 digits without country code prefix for Indian numbers
   */
  static getOtpAutogenUrl(apiKey: string, phone: string, template: string, useAutogen2: boolean = false): string {
    // Normalize phone number - remove all non-digits
    let normalizedPhone = phone.replace(/\D/g, '');
    
    // Remove country code if present (91 for India)
    // 2factor.in AUTOGEN endpoint expects 10-digit Indian numbers without country code
    if (normalizedPhone.startsWith('91') && normalizedPhone.length === 12) {
      normalizedPhone = normalizedPhone.substring(2); // Remove '91' prefix
    } else if (normalizedPhone.length > 10) {
      // If longer than 10, might have country code - try to extract last 10 digits
      normalizedPhone = normalizedPhone.substring(normalizedPhone.length - 10);
    }
    
    // Ensure we have exactly 10 digits for Indian numbers
    if (normalizedPhone.length !== 10) {
      // Log warning but proceed - might be international number
    }
    
    // Use AUTOGEN2 if requested (returns OTP in response)
    const endpoint = useAutogen2 ? 'AUTOGEN2' : 'AUTOGEN';
    
    // Build URL with /SMS/ path to ensure SMS delivery (not voice)
    const url = `${this.API_BASE_URL}/${apiKey}/${this.OTP_AUTOGEN_PATH}/${normalizedPhone}/${endpoint}/${template}`;
    return url;
  }
}

