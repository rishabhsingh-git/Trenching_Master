import { Injectable, Logger } from "@nestjs/common";
import { ConfigService } from "@nestjs/config";
import { ISmsProvider, SmsProviderResponse, BulkSmsProviderResponse } from "../interfaces/sms-provider.interface";
import { SmsProvider } from "../sms-provider.enum";
import { SingleSmsDto, BulkSmsMessageDto } from "../sms.dto";
import { SmsConstants } from "../sms.constants";

@Injectable()
export class TwoFactorProvider implements ISmsProvider {
  readonly name = SmsProvider.TwoFactor;
  private readonly logger = new Logger(TwoFactorProvider.name);
  private readonly apiKey: string;
  private readonly baseUrl: string;
  private readonly bulkUrl: string;
  private readonly defaultSenderId: string;
  private readonly smsTemplateName: string;

  constructor(private readonly configService: ConfigService) {
    // ========== RUNTIME ENVIRONMENT VARIABLES CHECK ==========
    this.logger.log(`[TwoFactorProvider] ========== RUNTIME ENV VARIABLES ==========`);
    
    // Read raw environment variables first
    const rawApiKey = this.configService.get<string>("SMS_2FACTOR_API_KEY");
    const rawSenderId = this.configService.get<string>("SMS_SENDER_ID");
    const rawTemplateName = this.configService.get<string>("SMS_TEMPLATE_NAME");
    
    // Also check process.env directly for comparison
    const processEnvApiKey = process.env.SMS_2FACTOR_API_KEY;
    const processEnvSenderId = process.env.SMS_SENDER_ID;
    const processEnvTemplateName = process.env.SMS_TEMPLATE_NAME;
    
    // Log raw values from ConfigService
    this.logger.log(`[TwoFactorProvider] ConfigService values:`);
    this.logger.log(`  - SMS_2FACTOR_API_KEY: ${rawApiKey ? `"${rawApiKey.substring(0, 8)}..." (length: ${rawApiKey.length})` : 'NOT SET (null/undefined)'}`);
    this.logger.log(`  - SMS_SENDER_ID: ${rawSenderId ? `"${rawSenderId}" (length: ${rawSenderId.length})` : 'NOT SET (null/undefined)'}`);
    this.logger.log(`  - SMS_TEMPLATE_NAME: ${rawTemplateName ? `"${rawTemplateName}" (length: ${rawTemplateName.length})` : 'NOT SET (null/undefined)'}`);
    
    // Log process.env values for comparison
    this.logger.log(`[TwoFactorProvider] process.env values (direct):`);
    this.logger.log(`  - SMS_2FACTOR_API_KEY: ${processEnvApiKey ? `"${processEnvApiKey.substring(0, 8)}..." (length: ${processEnvApiKey.length})` : 'NOT SET'}`);
    this.logger.log(`  - SMS_SENDER_ID: ${processEnvSenderId ? `"${processEnvSenderId}" (length: ${processEnvSenderId.length})` : 'NOT SET'}`);
    this.logger.log(`  - SMS_TEMPLATE_NAME: ${processEnvTemplateName ? `"${processEnvTemplateName}" (length: ${processEnvTemplateName.length})` : 'NOT SET'}`);
    
    // Show character-by-character breakdown for sender ID and template name
    if (rawSenderId) {
      this.logger.log(`[TwoFactorProvider] SMS_SENDER_ID character breakdown:`);
      Array.from(rawSenderId).forEach((char, idx) => {
        this.logger.log(`    [${idx}]: "${char}" (code: ${char.charCodeAt(0)})`);
      });
    }
    
    if (rawTemplateName) {
      this.logger.log(`[TwoFactorProvider] SMS_TEMPLATE_NAME character breakdown:`);
      Array.from(rawTemplateName).forEach((char, idx) => {
        this.logger.log(`    [${idx}]: "${char}" (code: ${char.charCodeAt(0)})`);
      });
    }
    
    // Set values with defaults
    this.apiKey = rawApiKey || "";
    this.defaultSenderId = (rawSenderId || SmsConstants.DEFAULT_SENDER_ID).trim();
    this.smsTemplateName = (rawTemplateName || SmsConstants.DEFAULT_OTP_TEMPLATE_NAME).trim();
    
    // Log final values being used
    this.logger.log(`[TwoFactorProvider] Final configuration values (after processing):`);
    this.logger.log(`  - API Key: ${this.apiKey ? `Configured (${this.apiKey.length} chars, first 8: ${this.apiKey.substring(0, 8)}...)` : 'NOT CONFIGURED'}`);
    this.logger.log(`  - Sender ID: "${this.defaultSenderId}" (length: ${this.defaultSenderId.length}, source: ${rawSenderId ? 'env' : 'default'})`);
    this.logger.log(`  - Template Name: "${this.smsTemplateName}" (length: ${this.smsTemplateName.length}, source: ${rawTemplateName ? 'env' : 'default'})`);
    
    // Show JSON representation for exact comparison
    this.logger.log(`[TwoFactorProvider] JSON representation (for exact comparison):`);
    this.logger.log(`  - Sender ID JSON: ${JSON.stringify(this.defaultSenderId)}`);
    this.logger.log(`  - Template Name JSON: ${JSON.stringify(this.smsTemplateName)}`);
    this.logger.log(`[TwoFactorProvider] ===========================================`);
    
    if (!this.apiKey) {
      this.logger.warn("SMS_2FACTOR_API_KEY is not configured");
      // Set default URLs even without API key (will fail later with proper error)
      this.baseUrl = `${SmsConstants.API_BASE_URL}/TRANS_SMS/SEND`;
      this.bulkUrl = `${SmsConstants.API_BASE_URL}/TRANS_SMS/Bulk`;
    } else {
      // Set URLs with API key in the path
      this.baseUrl = SmsConstants.getSingleSmsUrl(this.apiKey);
      this.bulkUrl = SmsConstants.getBulkSmsUrl(this.apiKey);
    }
    
    this.logger.log(`[TwoFactorProvider] Initialized - Base URL: ${this.baseUrl.substring(0, 60)}...`);
  }

  async sendSingleSms(dto: SingleSmsDto): Promise<SmsProviderResponse> {
    const senderId = (dto.from || this.defaultSenderId).trim();
    this.logger.log(`[TwoFactorProvider.sendSingleSms] ========== SMS REQUEST START ==========`);
    this.logger.log(`[TwoFactorProvider.sendSingleSms] Recipient (To): "${dto.to}" (length: ${dto.to.length})`);
    this.logger.log(`[TwoFactorProvider.sendSingleSms] Sender ID (From): "${senderId}" (length: ${senderId.length})`);
    this.logger.log(`[TwoFactorProvider.sendSingleSms] Template Name: "${this.smsTemplateName}" (length: ${this.smsTemplateName.length})`);
    this.logger.log(`[TwoFactorProvider.sendSingleSms] API Key configured: ${this.apiKey ? `Yes (${this.apiKey.length} chars)` : 'No'}`);
    
    // Check if sending to same number (potential testing/restriction issue)
    const normalizedTo = dto.to.replace(/\D/g, ''); // Remove non-digits
    const normalizedFrom = senderId.replace(/\D/g, ''); // Remove non-digits
    if (normalizedTo === normalizedFrom || normalizedTo.includes(normalizedFrom) || normalizedFrom.includes(normalizedTo)) {
      this.logger.warn(`[TwoFactorProvider.sendSingleSms] ⚠️ WARNING: Recipient number "${dto.to}" might be same as sender ID "${senderId}" - some providers restrict this`);
    }
    
    // Check for common test number patterns
    if (dto.to.includes('7020402206') || dto.to === '7020402206') {
      this.logger.log(`[TwoFactorProvider.sendSingleSms] ℹ️ INFO: Sending to test number 7020402206`);
    }
    
    if (!this.apiKey) {
      this.logger.error(`[TwoFactorProvider.sendSingleSms] SMS_2FACTOR_API_KEY is not configured`);
      return {
        success: false,
        error: "SMS API key is not configured",
        status: "failed"
      };
    }

    // Check if this is an OTP message (has template name configured) - use AUTOGEN endpoint
    // AUTOGEN endpoint format: GET /API/V1/{apiKey}/SMS/{phone}/AUTOGEN/{template}
    if (this.smsTemplateName && dto.message && dto.message.match(/\d{4,6}/)) {
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Detected OTP message - using AUTOGEN endpoint`);
      return await this.sendOtpViaAutogen(dto.to, this.smsTemplateName);
    }

    try {
      // For ADDON_SERVICES/SEND/TSMS endpoint, use From, To, Msg, TemplateName parameters
      // Note: Parameter names are case-sensitive and must match exactly
      // When using templates, some providers require only template variables, not full message
      const formData = new URLSearchParams();
      formData.append("From", senderId);
      formData.append("To", dto.to);
      
      // TemplateName is required for template-based SMS
      if (this.smsTemplateName) {
        formData.append("TemplateName", this.smsTemplateName);
        this.logger.log(`[TwoFactorProvider.sendSingleSms] Added TemplateName to request: "${this.smsTemplateName}"`);
        
        // For template-based SMS, try extracting OTP from message and send as variable
        // Some templates use variables like {#} or {#var#} for OTP
        // Try to extract OTP from message (usually 4-6 digits at the start)
        const otpMatch = dto.message.match(/^(\d{4,6})/);
        if (otpMatch) {
          const otpValue = otpMatch[1];
          this.logger.log(`[TwoFactorProvider.sendSingleSms] Detected OTP in message: ${otpValue}`);
          // Try common template variable names for OTP
          // Some providers use: OTP, otp, var1, var, #, etc.
          formData.append("var1", otpValue); // Common variable name
          this.logger.log(`[TwoFactorProvider.sendSingleSms] Added OTP as var1: ${otpValue}`);
        }
        
        // Still include Msg as fallback (some providers need both)
        formData.append("Msg", dto.message);
      } else {
        // No template - send full message
        formData.append("Msg", dto.message);
        this.logger.warn(`[TwoFactorProvider.sendSingleSms] TemplateName not configured - SMS may fail if template is required`);
      }
      
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Request parameters being sent:`);
      this.logger.log(`  - From: "${formData.get("From")}" (exact value, length: ${formData.get("From")?.length})`);
      this.logger.log(`  - To: "${formData.get("To")}"`);
      this.logger.log(`  - Msg: "${formData.get("Msg")?.substring(0, 50)}..." (length: ${formData.get("Msg")?.length})`);
      this.logger.log(`  - TemplateName: "${formData.get("TemplateName") || 'NOT SET'}"`);

      if (dto.scheduleTime) {
        formData.append("scheduletime", dto.scheduleTime);
      }
      if (dto.peid) {
        formData.append("peid", dto.peid);
      }
      if (dto.ctid) {
        formData.append("ctid", dto.ctid);
      }
      if (dto.campaignName) {
        formData.append("campaignname", dto.campaignName);
      }
      if (dto.campaignWebhook) {
        formData.append("campaignwebhook", dto.campaignWebhook);
      }

      const requestBody = formData.toString();
      this.logger.log(`[TwoFactorProvider.sendSingleSms] ========== REQUEST DETAILS ==========`);
      this.logger.log(`[TwoFactorProvider.sendSingleSms] URL: ${this.baseUrl}`);
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Request body (full): ${requestBody}`);
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Request body (formatted):`);
      const params = requestBody.split('&');
      params.forEach(param => {
        const [key, value] = param.split('=');
        if (key === 'Msg') {
          this.logger.log(`  ${key}=${decodeURIComponent(value || '').substring(0, 50)}...`);
        } else {
          this.logger.log(`  ${key}=${decodeURIComponent(value || '')}`);
        }
      });
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Parameter verification:`);
      const fromValue = formData.get("From") || '';
      const templateValue = formData.get("TemplateName") || '';
      this.logger.log(`  - From: "${fromValue}" (length: ${fromValue.length}, char codes: ${Array.from(fromValue).map(c => c.charCodeAt(0)).join(',')})`);
      this.logger.log(`  - TemplateName: "${templateValue}" (length: ${templateValue.length}${templateValue ? `, char codes: ${Array.from(templateValue).map(c => c.charCodeAt(0)).join(',')}` : ', NOT SET'})`);
      this.logger.log(`  - To: "${formData.get("To")}"`);
      this.logger.log(`  - Msg length: ${formData.get("Msg")?.length || 0}`);

      const response = await fetch(this.baseUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/x-www-form-urlencoded",
          "Accept": "application/json"
        },
        body: formData.toString()
      });
      
      this.logger.log(`[TwoFactorProvider.sendSingleSms] ========== RESPONSE ANALYSIS ==========`);
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Response status: ${response.status}`);
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Response headers: ${JSON.stringify(Object.fromEntries(response.headers.entries()))}`);
      
      let data: { Status?: string; Details?: string; Message?: string };
      
      // Read response body only once
      const contentType = response.headers.get("content-type");
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Response content-type: ${contentType}`);
      
      if (contentType && contentType.includes("application/json")) {
        data = await response.json() as { Status?: string; Details?: string; Message?: string };
      } else {
        const errorText = await response.text();
        this.logger.error(`[TwoFactorProvider.sendSingleSms] ========== HTTP ERROR DETAILS ==========`);
        this.logger.error(`[TwoFactorProvider.sendSingleSms] Status Code: ${response.status}`);
        this.logger.error(`[TwoFactorProvider.sendSingleSms] Content-Type: ${contentType}`);
        this.logger.error(`[TwoFactorProvider.sendSingleSms] Response Body (first 1000 chars): ${errorText.substring(0, 1000)}`);
        this.logger.error(`[TwoFactorProvider.sendSingleSms] Response Body (full length): ${errorText.length} characters`);
        this.logger.error(`[TwoFactorProvider.sendSingleSms] =========================================`);
        // Return error response
        return {
          success: false,
          error: `API returned ${response.status}: ${errorText.substring(0, 200)}`,
          status: "failed"
        };
      }
      
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Response data (raw): ${JSON.stringify(data, null, 2)}`);
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Response Status field: "${data.Status}"`);
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Response Details field: "${data.Details || 'N/A'}"`);
      this.logger.log(`[TwoFactorProvider.sendSingleSms] Response Message field: "${data.Message || 'N/A'}"`);

      if (data.Status === "Success") {
        this.logger.log(`[TwoFactorProvider.sendSingleSms] ✅ SMS sent successfully - Message ID: ${data.Details}`);
        return {
          success: true,
          messageId: data.Details || "",
          status: "sent"
        };
      } else {
        const errorMsg = data.Details || data.Message || "Failed to send SMS";
        this.logger.error(`[TwoFactorProvider.sendSingleSms] ❌ SMS FAILED - Error: ${errorMsg}`);
        
        // ========== DETAILED ERROR ANALYSIS ==========
        this.logger.error(`[TwoFactorProvider.sendSingleSms] ========== DETAILED ERROR ANALYSIS ==========`);
        this.logger.error(`[TwoFactorProvider.sendSingleSms] Error Message: "${errorMsg}"`);
        this.logger.error(`[TwoFactorProvider.sendSingleSms] Error Type: ${data.Status || 'Unknown'}`);
        
        // Analyze the specific error
        if (errorMsg.includes("Incorrect sender id and TemplateName") || errorMsg.includes("Incorrect sender id")) {
          this.logger.error(`[TwoFactorProvider.sendSingleSms] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms] ERROR TYPE: Sender ID and/or Template Name Mismatch`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
          
          // Show what was sent
          this.logger.error(`[TwoFactorProvider.sendSingleSms] WHAT WAS SENT TO API:`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   Sender ID (From): "${senderId}"`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]     - Length: ${senderId.length} characters`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]     - Character codes: [${Array.from(senderId).map(c => c.charCodeAt(0)).join(', ')}]`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]     - Hex representation: ${Array.from(senderId).map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join(' ')}`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]     - JSON: ${JSON.stringify(senderId)}`);
          
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   Template Name: "${this.smsTemplateName}"`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]     - Length: ${this.smsTemplateName.length} characters`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]     - Character codes: [${Array.from(this.smsTemplateName).map(c => c.charCodeAt(0)).join(', ')}]`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]     - Hex representation: ${Array.from(this.smsTemplateName).map(c => c.charCodeAt(0).toString(16).padStart(2, '0')).join(' ')}`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]     - JSON: ${JSON.stringify(this.smsTemplateName)}`);
          
          // Show request URL
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   Request URL: ${this.baseUrl}`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   Request Method: POST`);
          
          // Show all form data parameters
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   All Request Parameters:`);
          const allParams = requestBody.split('&');
          allParams.forEach(param => {
            const [key, value] = param.split('=');
            const decodedValue = decodeURIComponent(value || '');
            this.logger.error(`[TwoFactorProvider.sendSingleSms]     ${key}: "${decodedValue}" (length: ${decodedValue.length})`);
          });
          
          // Possible causes
          this.logger.error(`[TwoFactorProvider.sendSingleSms] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms] POSSIBLE CAUSES:`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   1. Template name "${this.smsTemplateName}" does NOT exist in your 2factor.in dashboard`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   2. Template name "${this.smsTemplateName}" exists but is NOT APPROVED`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   3. Template name "${this.smsTemplateName}" is APPROVED but NOT linked to sender ID "${senderId}"`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   4. Sender ID "${senderId}" does NOT exist in your 2factor.in account`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   5. Sender ID "${senderId}" exists but is NOT active/approved`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   6. Case sensitivity mismatch (e.g., "TRNCHM" vs "trnchm" or "TrenchingMaster" vs "trenchingmaster")`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   7. Hidden characters (spaces, tabs, special chars) in template name or sender ID`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   8. Template name or sender ID in dashboard has different spelling/format`);
          
          // Action items
          this.logger.error(`[TwoFactorProvider.sendSingleSms] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms] ACTION ITEMS:`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   1. Log in to 2factor.in dashboard`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   2. Go to Templates section`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   3. Find template with EXACT name: "${this.smsTemplateName}"`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   4. Verify template status is "APPROVED" (not pending/rejected)`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   5. Check which sender ID is linked to this template`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   6. Go to Sender IDs section`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   7. Find sender ID: "${senderId}"`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   8. Verify sender ID is active and approved`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   9. Copy EXACT template name and sender ID from dashboard`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   10. Compare character-by-character with values shown above`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   11. Update .env file if there's any mismatch`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms]   12. Restart server after updating .env`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms] ━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━`);
        } else if (errorMsg.includes("Missing") || errorMsg.includes("required")) {
          this.logger.error(`[TwoFactorProvider.sendSingleSms] ERROR TYPE: Missing Required Parameter`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms] Check if all required parameters are being sent`);
        } else if (errorMsg.includes("Invalid") || errorMsg.includes("invalid")) {
          this.logger.error(`[TwoFactorProvider.sendSingleSms] ERROR TYPE: Invalid Parameter Value`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms] Check if parameter values are in correct format`);
        } else {
          this.logger.error(`[TwoFactorProvider.sendSingleSms] ERROR TYPE: Unknown Error`);
          this.logger.error(`[TwoFactorProvider.sendSingleSms] Full error details: ${JSON.stringify(data, null, 2)}`);
        }
        
        this.logger.error(`[TwoFactorProvider.sendSingleSms] ================================================`);
        
        return {
          success: false,
          error: errorMsg,
          status: "failed"
        };
      }
    } catch (error: any) {
      this.logger.error(`[TwoFactorProvider.sendSingleSms] Exception sending SMS: ${error.message}`, error.stack);
      return {
        success: false,
        error: error.message || "Unknown error occurred",
        status: "failed"
      };
    }
  }

  /**
   * Send OTP using 2factor.in AUTOGEN2 endpoint for SMS
   * Format: GET https://2factor.in/API/V1/{apiKey}/SMS/{phone}/AUTOGEN2/{template}
   * AUTOGEN2 returns the OTP in the response so we can update our database
   * This endpoint automatically generates and sends the OTP via SMS
   * Note: Using /SMS/ path ensures SMS delivery (not voice)
   */
  private async sendOtpViaAutogen(phone: string, template: string): Promise<SmsProviderResponse & { otpCode?: string; sessionId?: string }> {
    this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] ========== USING AUTOGEN2 SMS ENDPOINT ==========`);
    this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] Phone (raw): ${phone}`);
    this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] Template: ${template}`);
    this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] Using AUTOGEN2 to get OTP in response`);
    
    try {
      // Build AUTOGEN2 URL - returns OTP in response
      const autogenUrl = SmsConstants.getOtpAutogenUrl(this.apiKey, phone, template, true); // true = use AUTOGEN2
      this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] Full URL: ${autogenUrl}`);
      
      // Verify URL contains /SMS/ and not /VOICE/
      if (autogenUrl.includes('/VOICE/')) {
        this.logger.error(`[TwoFactorProvider.sendOtpViaAutogen] ❌ ERROR: URL contains /VOICE/ - this will send voice OTP!`);
        return {
          success: false,
          error: "URL incorrectly configured for voice OTP instead of SMS",
          status: "failed"
        };
      }
      
      if (!autogenUrl.includes('/SMS/')) {
        this.logger.error(`[TwoFactorProvider.sendOtpViaAutogen] ❌ ERROR: URL does not contain /SMS/ path!`);
        return {
          success: false,
          error: "URL incorrectly configured - missing /SMS/ path",
          status: "failed"
        };
      }
      
      if (!autogenUrl.includes('/AUTOGEN2/')) {
        this.logger.error(`[TwoFactorProvider.sendOtpViaAutogen] ❌ ERROR: URL does not contain /AUTOGEN2/ endpoint!`);
        return {
          success: false,
          error: "URL incorrectly configured - should use AUTOGEN2 to get OTP",
          status: "failed"
        };
      }
      
      this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] ✅ URL verified - using SMS AUTOGEN2 endpoint`);
      
      // Make GET request to AUTOGEN2 endpoint
      const response = await fetch(autogenUrl, {
        method: "GET",
        headers: {
          "Accept": "application/json"
        }
      });
      
      this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] Response status: ${response.status}`);
      
      let data: { Status?: string; Details?: string; OTP?: string };
      
      const contentType = response.headers.get("content-type");
      this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] Response content-type: ${contentType}`);
      
      if (contentType && contentType.includes("application/json")) {
        data = await response.json() as { Status?: string; Details?: string; OTP?: string };
      } else {
        const errorText = await response.text();
        this.logger.error(`[TwoFactorProvider.sendOtpViaAutogen] HTTP Error - Status: ${response.status}, Body: ${errorText.substring(0, 500)}`);
        return {
          success: false,
          error: `API returned ${response.status}: ${errorText.substring(0, 200)}`,
          status: "failed"
        };
      }
      
      this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] Response data: ${JSON.stringify(data, null, 2)}`);
      
      if (data.Status === "Success") {
        const sessionId = data.Details || "";
        const otpCode = data.OTP || "";
        
        this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] ✅ OTP sent successfully via AUTOGEN2`);
        this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] Session ID: ${sessionId}`);
        this.logger.log(`[TwoFactorProvider.sendOtpViaAutogen] Generated OTP: ${otpCode} (returned in response)`);
        
        // Return OTP code and session ID so we can update our database
        return {
          success: true,
          messageId: sessionId, // Session ID for verification
          status: "sent",
          otpCode: otpCode, // OTP that 2factor.in generated
          sessionId: sessionId // Session ID from 2factor.in
        };
      } else {
        const errorMsg = data.Details || "Failed to send OTP";
        this.logger.error(`[TwoFactorProvider.sendOtpViaAutogen] ❌ OTP sending failed - Error: ${errorMsg}`);
        return {
          success: false,
          error: errorMsg,
          status: "failed"
        };
      }
    } catch (error: any) {
      this.logger.error(`[TwoFactorProvider.sendOtpViaAutogen] Exception: ${error.message}`, error.stack);
      return {
        success: false,
        error: error.message || "Unknown error occurred",
        status: "failed"
      };
    }
  }

  async sendBulkSms(messages: BulkSmsMessageDto[]): Promise<BulkSmsProviderResponse> {
    this.logger.log(`[TwoFactorProvider.sendBulkSms] Starting - Messages: ${messages.length}`);
    try {
      const payload: any = {
        module: "TRANS_SMS",
        apikey: this.apiKey,
        messages: messages.map(msg => ({
          smsFrom: msg.smsFrom || this.defaultSenderId,
          smsTo: msg.smsTo,
          smsText: msg.smsText,
          ...(msg.callback_value1 && { callback_value1: msg.callback_value1 }),
          ...(msg.callback_value2 && { callback_value2: msg.callback_value2 }),
          ...(msg.callback_format && { callback_format: msg.callback_format })
        }))
      };
      
      if (this.smsTemplateName) {
        payload.templateName = this.smsTemplateName;
      }

      const response = await fetch(this.bulkUrl, {
        method: "POST",
        headers: {
          "Content-Type": "application/json"
        },
        body: JSON.stringify(payload)
      });

      const data = await response.json() as {
        success?: boolean;
        requestId?: string;
        messageCount?: number;
        timestamp?: string;
        processingTime?: number;
        messages?: any[];
        rejectedSamples?: any[];
        error?: string;
        errorType?: string;
        details?: any;
      };

      if (data.success) {
        return {
          success: true,
          requestId: data.requestId || "",
          messageCount: data.messageCount || 0,
          timestamp: data.timestamp || new Date().toISOString(),
          processingTime: data.processingTime || 0,
          messages: data.messages || [],
          rejectedSamples: data.rejectedSamples
        };
      } else {
        return {
          success: false,
          requestId: data.requestId || "",
          messageCount: 0,
          timestamp: data.timestamp || new Date().toISOString(),
          processingTime: 0,
          messages: [],
          error: data.error,
          errorType: data.errorType,
          details: data.details
        };
      }
    } catch (error: any) {
      this.logger.error(`Error sending bulk SMS via 2Factor: ${error.message}`, error.stack);
      return {
        success: false,
        requestId: "",
        messageCount: 0,
        timestamp: new Date().toISOString(),
        processingTime: 0,
        messages: [],
        error: error.message || "Unknown error occurred",
        errorType: "UnexpectedError"
      };
    }
  }
}


